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
// WiFi 설정
// =======================
const char* ssid = "esp8266";
const char* password = "1q2w3e4r!";

// =======================
// MQTT 서버 설정
// =======================
const char* mqtt_server = "iot.jimindev.com";
const int mqtt_port = 1883;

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

// =======================
// WiFi 연결 함수
// =======================
void setup_wifi() {
  delay(1000);

  DBG_PRINTLN("");
  DBG_PRINT("WiFi 연결 중: ");
  DBG_PRINTLN(ssid);

  WiFi.begin(ssid, password);

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    DBG_PRINT(".");
  }

  DBG_PRINTLN("");
  DBG_PRINTLN("WiFi 연결 완료");
  DBG_PRINT("ESP8266 IP 주소: ");
  DBG_PRINTLN(WiFi.localIP());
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

  if (copyLen >= 1 && message[0] == 'O') {
    DBG_PRINTLN("문 열림 명령 수신");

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
// MQTT 재연결 함수
// =======================
void reconnect() {
  while (!client.connected()) {
    DBG_PRINT("MQTT 연결 시도 중... ");

    String clientId = "ESP8266_DoorLock_";
    clientId += String(random(0xffff), HEX);

    if (client.connect(clientId.c_str())) {
      DBG_PRINTLN("성공");

      client.subscribe(sub_topic);
      DBG_PRINT("구독 토픽 : ");
      DBG_PRINTLN(sub_topic);

      client.publish(pub_topic, "CLOSED");
    } 
    else {
      DBG_PRINT("실패, rc=");
      DBG_PRINT(client.state());
      DBG_PRINTLN(" 5초 후 재시도");
      delay(5000);
    }
  }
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

        if (strcmp(rxBuffer, "OPEN") == 0) {
          client.publish(pub_topic, "OPEN");
          DBG_PRINTLN("MQTT 상태 전송 : OPEN");
        }
        else if (strcmp(rxBuffer, "CLOSED") == 0) {
          client.publish(pub_topic, "CLOSED");
          DBG_PRINTLN("MQTT 상태 전송 : CLOSED");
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
  if (!client.connected()) {
    reconnect();
  }

  client.loop();

  // LED 토글 복원 처리 (콜백에서 비동기 처리)
  if (ledPending && millis() - ledToggleTime >= 300) {
    digitalWrite(LED_BUILTIN, HIGH);
    ledPending = false;
  }

  read_atmega_rx();
}
