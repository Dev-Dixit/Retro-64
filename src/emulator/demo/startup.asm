; Common reset entry. Disable IRQs, wait for two PPU vblanks, then upload
; the palette and name table with rendering disabled.
reset:
SEI
CLD
LDX #$ff
TXS
INX
STX $2000
STX $2001
LDA #$40
STA $4017
LDA #0
STA $4010
BIT $2002
JSR vblank
JSR vblank
LDA #$3f
STA $2006
LDA #0
STA $2006
LDX #0
colors:
LDA palette,X
STA $2007
INX
CPX #32
BNE colors
LDA #$20
STA $2006
LDA #0
STA $2006
LDX #0
page0:
LDA map0,X
STA $2007
INX
BNE page0
page1:
LDA map1,X
STA $2007
INX
BNE page1
page2:
LDA map2,X
STA $2007
INX
BNE page2
page3:
LDA map3,X
STA $2007
INX
BNE page3
LDA #255
hide:
STA $0200,X
INX
BNE hide
LDA #0
STA $2005
STA $2005
STA $2003
LDA #2
STA $4014
LDA #30
STA $2001
JMP begin
vblank:
BIT $2002
BPL vblank
RTS
readpad:
LDA #1
STA $4016
LDA #0
STA $4016
STA $00
LDX #8
readbit:
LDA $4016
AND #1
CMP #1
ROL $00
DEX
BNE readbit
RTS
idle:
RTI
