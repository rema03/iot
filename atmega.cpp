#include <mega128.h>
#include <delay.h>

// =======================
// 핀 설정
// =======================
#define DOOR_LED PORTA.0      // PA0 LED
#define SOLENOID PORTB.0      // PB0 솔레노이드 제어

volatile unsigned char unlock_request = 0;
 
// =======================
// UART0 1문자 송신 함수
// =======================
void uart0_putchar(char data)
{
    while(!(UCSR0A & (1 << UDRE0)));
    UDR0 = data;
}

// =======================
// UART0 문자열 송신 함수
// =======================
void uart0_puts(char *str)
{
    while(*str)
    {
        uart0_putchar(*str);
        str++;
    }
}

// =======================
// UART0 초기화
// 16MHz, 9600bps 기준
// PE0 = RXD0
// PE1 = TXD0
// =======================
void uart0_init(void)
{
    UBRR0H = 0;
    UBRR0L = 103;

    // RX, TX, RX 인터럽트 활성화
    UCSR0B = (1 << RXEN0) | (1 << TXEN0) | (1 << RXCIE0);

    // 비동기, 8비트 데이터, 패리티 없음, 1 stop bit
    UCSR0C = (1 << UCSZ01) | (1 << UCSZ00);
}

// =======================
// UART0 수신 인터럽트
// ESP8266에서 'O' 수신 시 문 열림 요청
// =======================
interrupt [USART0_RXC] void uart0_rx_isr(void)
{
    char data;

    data = UDR0;

    if(data == 'O')
    {
        unlock_request = 1;
    }
}

// =======================
// 문 열림 동작
// =======================
void door_open_action(void)
{
    // LED ON
    // Active Low LED라서 0이면 켜짐
    DOOR_LED = 0;

    // 솔레노이드 ON
    // PB0 HIGH → TIP120 ON → 솔레노이드 동작
    SOLENOID = 1;

    // ESP8266에게 OPEN 상태 전송
    uart0_puts("OPEN\n");

    // 3초 유지
    delay_ms(3000);

    // 솔레노이드 OFF
    SOLENOID = 0;

    // LED OFF
    DOOR_LED = 1;

    // ESP8266에게 CLOSED 상태 전송
    uart0_puts("CLOSED\n");
}

void main(void)
{
    // PA0 출력 설정
    DDRA.0 = 1;

    // PB0 출력 설정
    DDRB.0 = 1;

    // 초기 상태
    // LED Active Low이므로 OFF = 1
    DOOR_LED = 1;

    // 솔레노이드 OFF
    SOLENOID = 0;

    uart0_init();

    #asm("sei")

    while(1)
    {
        if(unlock_request == 1)
        {
            unlock_request = 0;
            door_open_action();
        }
    }
}