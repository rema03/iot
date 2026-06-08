# IoT 클릭봇 사이트 동작 점검

## 기준 펌웨어

- ESP8266 구독 토픽: `demo_IOT/CLICK`
- ESP8266 발행 토픽: `demo_IOT/STATUS`
- 서버 제어 페이로드: `O`
- ATmega128 수신 문자: `O`
- ATmega128 상태 송신: `ACTIVE\n`, `IDLE\n`

## 점검 결과

데모 계정 `demo` 기준으로 사이트와 펌웨어의 동작 흐름은 맞습니다.

1. 대시보드에서 `CLICK`을 누르면 서버가 `demo_IOT/CLICK`에 `O`를 발행합니다.
2. ESP8266은 `O`를 받으면 ATmega128로 `O`를 전달합니다.
3. ATmega128은 클릭 액추에이터를 3초 동안 켜고 `ACTIVE`, `IDLE`을 UART로 보냅니다.
4. ESP8266은 UART 상태를 `demo_IOT/STATUS`에 발행합니다.
5. 서버는 `demo_IOT/STATUS`를 `demo` 계정의 클릭봇 상태로 반영하고 SSE로 화면을 갱신합니다.

## 수정 사항

- 회원가입/로그인 아이디 검증을 추가했습니다.
- 아이디는 MQTT 토픽 prefix로 사용되므로 영문, 숫자, 밑줄, 하이픈 3~32자로 제한했습니다.
- 이 검증이 없으면 `/`, `#`, `+`, 공백이 포함된 아이디가 MQTT 토픽을 깨뜨리거나 의도하지 않은 구독/상태 매칭을 만들 수 있습니다.

## 운영 주의

현재 ESP8266 코드는 `demo_IOT/CLICK`, `demo_IOT/STATUS`로 고정되어 있습니다. 실제 기기를 그대로 사용할 때는 `demo / demo` 계정으로 로그인해야 사이트와 기기가 맞물립니다.

다른 계정명으로 기기를 쓰려면 ESP8266 코드의 토픽도 같은 계정명으로 바꿔야 합니다. 예를 들어 `jimin` 계정은 `jimin_IOT/CLICK`, `jimin_IOT/STATUS`를 사용해야 합니다.
