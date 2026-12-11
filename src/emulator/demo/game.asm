; OAM page holds the ship and collectible / meteor. Zero-page $01 holds
; the decimal score and $02 is a frame timer for reseeding the target.
begin:
LDA #125
STA $0203
LDA #130
STA $0200
LDA #1
STA $0201
LDA #0
STA $0202
STA $01
STA $02
LDA #64
STA $0207
LDA #72
STA $0204
LDA #MODE_VALUE
BEQ crystal
LDA #6
STA $0205
LDA #2
JMP palette2
crystal:
LDA #2
STA $0205
LDA #1
palette2:
STA $0206
frame:
JSR vblank
LDA #0
STA $2003
LDA #2
STA $4014
LDA #$20
STA $2006
LDA #$7c
STA $2006
LDA $01
CLC
ADC #48
STA $2007
LDA #0
STA $2005
STA $2005
INC $02
JSR readpad
LDA $00
AND #1
BEQ notright
LDA $0203
CMP #241
BCS notright
INC $0203
notright:
LDA $00
AND #2
BEQ notleft
LDA $0203
CMP #9
BCC notleft
DEC $0203
notleft:
LDA $00
AND #4
BEQ notdown
LDA $0200
CMP #193
BCS notdown
INC $0200
notdown:
LDA $00
AND #8
BEQ notup
LDA $0200
CMP #51
BCC notup
DEC $0200
notup:
LDA #MODE_VALUE
BEQ collision
INC $0204
LDA $0204
CMP #197
BCC collision
JSR point
JSR relocate
collision:
LDA $0203
SEC
SBC $0207
CLC
ADC #7
CMP #15
BCS next
LDA $0200
SEC
SBC $0204
CLC
ADC #7
CMP #15
BCS next
LDA #MODE_VALUE
BEQ pickup
LDA #0
STA $01
JMP move
pickup:
JSR point
move:
JSR relocate
next:
JMP frame
point:
INC $01
LDA $01
CMP #10
BCC beep
LDA #0
STA $01
beep:
LDA #1
STA $4015
LDA #$83
STA $4000
LDA #$80
STA $4001
LDA #$78
STA $4002
LDA #$10
STA $4003
RTS
relocate:
LDA $02
CLC
ADC $0207
AND #$bf
CLC
ADC #25
STA $0207
LDA #MODE_VALUE
BNE top
LDA $02
CLC
ADC $0204
AND #127
CLC
ADC #54
STA $0204
RTS
top:
LDA #49
STA $0204
RTS
