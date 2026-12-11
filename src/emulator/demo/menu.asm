; Mapper 2 fixes this menu at $c000. Writes to a matching value in ROM
; avoid bus conflicts on discrete UxROM hardware.
begin:
LDA #0
STA $01
STA $02
STA $0202
LDA #7
STA $0201
LDA #62
STA $0203
menuFrame:
JSR vblank
LDA $01
BEQ first
LDA #135
JMP draw
first:
LDA #111
draw:
STA $0200
LDA #0
STA $2003
LDA #2
STA $4014
JSR readpad
LDA $00
AND #$90
BNE enter
LDA $00
AND #$2c
BEQ release
LDA $02
BNE menuFrame
LDA #1
STA $02
LDA $01
BEQ second
LDA #0
JMP choose
second:
LDA #1
choose:
STA $01
JMP menuFrame
release:
LDA #0
STA $02
JMP menuFrame
enter:
LDA $01
BEQ bankZero
LDA #1
STA bankOneValue
JMP $8000
bankZero:
LDA #0
STA bankZeroValue
JMP $8000
bankOneValue:
.bytes 1
bankZeroValue:
.bytes 0
