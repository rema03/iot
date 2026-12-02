#include <ESP8266WiFi.h>
#include <PubSubClient.h>

// 디버그 출력이 ATmega와의 직렬 통신을 방해하지 않도록 제어
#ifndef DEBUG
#define DEBUG 0
#endif

#if DEBUG
#define DBG_PRINT(x) Serial.print(x)
#define DBG_PRINTLN(x) Serial.println(x)
#else
#define DBG_PRINT(x)
#define DBG_PRINTLN(x)
#endif



// =======================
// WiFi 설정 (실제 기기 업로드 시 secrets.h 또는 빌드 플래그로 주입하세요)
// =======================
#ifndef WIFI_SSID
#define WIFI_SSID "YOUR_WIFI_SSID"
#endif
#ifndef WIFI_PASSWORD
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"
#endif
const char* ssid = WIFI_SSID;
const char* password = WIFI_PASSWORD;

// =======================
// MQTT 서버 설정
// =======================
const char* mqtt_server = "iot.jimindev.com";
const int mqtt_port = 1883;
#ifndef MQTT_USERNAME
#define MQTT_USERNAME "clickbot"
#endif
#ifndef MQTT_PASSWORD
#define MQTT_PASSWORD "CHANGE_ME_MQTT_PASSWORD"
#endif
const char* mqtt_user = MQTT_USERNAME;
const char* mqtt_pass = MQTT_PASSWORD;

// MQTT 토픽
const char* sub_topic = "demo_IOT/CLICK";    // 서버 -> ESP8266
const char* pub_topic = "demo_IOT/STATUS";   // ESP8266 -> 서버

WiFiClient espClient;
PubSubClient client(espClient);

// 수신 버퍼: 동적 String 대신 고정 크기 버퍼 사용 (힙 단편화 방지)
char rxBuffer[128];
size_t rxIndex = 0;

// LED 비동기 토글 상태(콜백에서 delay 제거)
bool ledPending = false;
unsigned long ledToggleTime = 0;
unsigned long lastReconnectAttempt = 0;
unsigned long lastWifiAttempt = 0;

// =======================
// WiFi 연결 함수
// =======================
void start_wifi() {
  DBG_PRINT("WiFi 연결 시도: ");
  DBG_PRINTLN(ssid);
  WiFi.mode(WIFI_STA);
  WiFi.begin(ssid, password);
}

void setup_wifi() {
  delay(1000);
  DBG_PRINTLN("");
  start_wifi();

  unsigned long waitStart = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - waitStart < 15000) {
    delay(500);
    DBG_PRINT(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    DBG_PRINTLN("");
    DBG_PRINTLN("WiFi 연결 완료");
    DBG_PRINT("ESP8266 IP 주소: ");
    DBG_PRINTLN(WiFi.localIP());
  } else {
    DBG_PRINTLN("\n초기 WiFi 연결 지연: 백그라운드 재시도 전환");
  }
}

// =======================
// MQTT 메시지 수신 함수
// =======================
void callback(char* topic, byte* payload, unsigned int length) {
  // payload를 안전하게 복사해서 처리
  char message[64];
  unsigned int copyLen = (length < sizeof(message) - 1) ? length : (sizeof(message) - 1);
  memcpy(message, payload, copyLen);
  message[copyLen] = '\0';

  DBG_PRINT("MQTT 수신 토픽 : ");
  DBG_PRINTLN(topic);
  DBG_PRINT("MQTT 수신 메시지 : ");
  DBG_PRINTLN(message);

  if (strcmp(message, "O") == 0) {
    DBG_PRINTLN("클릭 명령 수신");

    // 내장 LED 비동기 토글: 콜백에서 delay 사용 금지
    digitalWrite(LED_BUILTIN, LOW);
    ledPending = true;
    ledToggleTime = millis();

    // ATmega128로 명령 전송
    Serial.write('O');
    DBG_PRINTLN("ATmega128로 O 전송");

    client.publish(pub_topic, "COMMAND_SENT");
  }
}

// =======================
// MQTT 재연결 함수 (논블로킹)
// =======================
bool tryReconnect() {
  DBG_PRINT("MQTT 연결 시도 중... ");

  String clientId = "ESP8266_Clickbot_";
  clientId += String(ESP.getChipId(), HEX);

  if (client.connect(clientId.c_str(), mqtt_user, mqtt_pass)) {
    DBG_PRINTLN("성공");

    client.subscribe(sub_topic);
    DBG_PRINT("구독 토픽 : ");
    DBG_PRINTLN(sub_topic);

    client.publish(pub_topic, "IDLE");
    return true;
  }

  DBG_PRINT("실패, rc=");
  DBG_PRINTLN(client.state());
  return false;
}

// =======================
// ESP8266 RX핀 입력 확인 함수
// ATmega128 PE1/TXD0 -> ESP8266 RX 로 들어온 값 출력
// =======================
void read_atmega_rx() {
  while (Serial.available()) {
    char c = Serial.read();

    // 라인 종료을 기준으로 메시지 처리 (\n 기준). \r은 무시
    if (c == '\n') {
      // null-terminate
      rxBuffer[rxIndex] = '\0';

      // trim CR (\r) 끝 문자
      if (rxIndex > 0 && rxBuffer[rxIndex - 1] == '\r') {
        rxBuffer[rxIndex - 1] = '\0';
      }

      if (rxIndex > 0) {
        DBG_PRINT("RX핀 입력 : ");
        DBG_PRINTLN(rxBuffer);

        if (strcmp(rxBuffer, "ACTIVE") == 0) {
          client.publish(pub_topic, "ACTIVE");
          DBG_PRINTLN("MQTT 상태 전송 : ACTIVE");
        }
        else if (strcmp(rxBuffer, "IDLE") == 0) {
          client.publish(pub_topic, "IDLE");
          DBG_PRINTLN("MQTT 상태 전송 : IDLE");
        }
        else if (strcmp(rxBuffer, "OK") == 0) {
          client.publish(pub_topic, "OK");
          DBG_PRINTLN("MQTT 상태 전송 : OK");
        }
      }

      // 인덱스 리셋
      rxIndex = 0;
      rxBuffer[0] = '\0';
    }
    else if (c != '\r') {
      // 버퍼 오버플로우 방지
      if (rxIndex + 1 < sizeof(rxBuffer)) {
        rxBuffer[rxIndex++] = c;
      }
      else {
        // 오버플로우 시 버퍼 초기화
        rxIndex = 0;
        rxBuffer[0] = '\0';
      }
    }
  }
}

// =======================
// 초기 설정
// =======================
void setup() {
  Serial.begin(9600);

  pinMode(LED_BUILTIN, OUTPUT);
  digitalWrite(LED_BUILTIN, HIGH); // 내장 LED OFF

  setup_wifi();

  client.setServer(mqtt_server, mqtt_port);
  client.setCallback(callback);
}

// =======================
// 메인 루프
// =======================
void loop() {
  unsigned long now = millis();
  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastWifiAttempt >= 10000) {
      lastWifiAttempt = now;
      start_wifi();
    }
  } else if (!client.connected()) {
    if (now - lastReconnectAttempt >= 5000) {
      lastReconnectAttempt = now;
      if (tryReconnect()) {
        lastReconnectAttempt = 0;
      }
    }
  } else {
    client.loop();
  }

  // LED 토글 복원 처리 (콜백에서 비동기 처리)
  if (ledPending && millis() - ledToggleTime >= 300) {
    digitalWrite(LED_BUILTIN, HIGH);
    ledPending = false;
  }

  read_atmega_rx();
}
