"""Author v72's 16 local MP3 effects from scratch. Python 3 + imageio-ffmpeg.
Physical noise, resonators, bell partials and cartoon formants; no sampled people.
Run from repo root. No user media, microphone, network or credentials required.
"""
import math as m
import random
from array import array
from pathlib import Path
from subprocess import run
from imageio_ffmpeg import get_ffmpeg_exe

F = 48000
out = Path('assets/sfx')
out.mkdir(exist_ok=True, parents=True)
rng = random.Random(72)
U = rng.uniform
ff = get_ffmpeg_exe()

def layer(offset, length, fn):
    start = round(F*offset)
    count = round(F*length)
    for i in range(count):
        x = i/count
        buf[start+i] += fn(x,i/F)*min(1,x*110,(1-x)*36)

def ring(time, f, length, level, sweep=0, shape=1):
    def osc(x,t):
        a = m.tau*t*(f+sweep*x*.5)
        return level*m.exp(-shape*4*x)*(m.sin(a)+.22*m.sin(2.011*a)+.12*m.sin(3.04*a))
    layer(time,length,osc)

def rustle(time, length, level, lp=.4, hp=.05, decay=3):
    low = high = 0
    def wave(x,t):
        nonlocal low, high
        low += lp*(U(-1,1)-low)
        high += hp*(low-high)
        return level*(low-high)*m.exp(-decay*x)
    layer(time,length,wave)

def chime(t, f, v=1, d=.72):
    for k,g,s in [(1,.65,1),(2.005,.2,1.3),(3.84,.1,1.6),(5.02,.047,2.3)]:
        ring(t,f*k,d,g*v,0,s)

def pop(t, f, v=1, d=.125):
    ring(t,f,d,v,2.4*f,.9)
    rustle(t,d/2,.5*v,.9,.2)

def save(name):
    global buf
    n = len(buf)
    while n and abs(buf[n-1])<.00001:
        n -= 1
    tmp = array('f')
    gain = .73/max(map(abs,buf[:n]))
    for i in range(n+int(.22*F)):
        for ear in (0,1):
            z = buf[i]
            for ms,k in ((21,.09),(38,.06),(72,.035),(115,.022),(171,.015)):
                p=i-int(F*(ms+ear*(ms%9))/1000)
                if p>=0:
                    z += buf[p]*k
            tmp.append(m.tanh(gain*z))
    run([ff,'-v','error','-f','f32le','-ar',str(F),'-ac','2','-i','-','-codec:a','libmp3lame','-b:a','192k','-map_metadata','-1','-y',str(out/(name+'.mp3'))],input=tmp.tobytes(),check=True)
    buf = [0.]*(3*F)

buf = [0.]*(3*F)
pop(0,535)
save('pop_soft')
pop(0,245,1,.23)
pop(.059,607,.45)
save('pop_big')
rustle(.01,.72,1.4,.5,.07)
for i in range(42):
    t=U(.01,.52)
    pop(t,U(260,1800),U(.04,.22)*(1-t),U(.035,.15))
save('water_splash')
for i in range(9):
    pop(.036*i,U(500,1290),.32,.08)
    rustle(.036*i,.11,.52)
save('bubble_rub')
for i in range(26):
    t=U(.002,.13) + (0 if i<18 else .126)
    rustle(t,U(.008,.07),U(.22,1),U(.45,.92),.14)
    ring(t,U(170,570),.047,.19,-100,1.8)
save('crunch_bite')
rustle(0,.47,.51,.33,.025,1.5)
for i in range(13):
    pop(i*.03,U(240,650),U(.11,.49),.068)
ring(.39,157,.18,.62,93)
save('slurp_drink')
for i in range(8):
    rustle(i*.056,.45,.5+.59*m.sin(i*.49),.08+i*.04,.006)
for i in range(21):
    rustle(U(.01,.64),.021,U(.06,.23),.9,.5)
save('fire_breath')
for i in range(12):
    chime(.032*i,U(1250,2800),.12,.3)
    rustle(i*.026,.04,.54,.9,.55)
chime(.33,1357,.53)
save('freeze_ice')
# Cartoon laughter, breath/voiced pulses through different vowel resonances.
for name,base in (('giggle_kid',493),('giggle_char',335)):
    for i,step in enumerate([1,1.18,.94,.84]):
        f=base*step
        def vowel(x,t):
            a=m.tau*f*t*(1+.18*m.sin(m.pi*x)-.14*x)
            return m.sin(m.pi*x)**.65*sum(v*m.sin(k*a) for k,v in enumerate([0,.42,.47,.11,.21,.18,.044,.064,.03]))
        rustle(i*.125,.08,.48,.52,.09)
        layer(i*.125+.012,.113,vowel)
    save(name)
layer(.0,.51,lambda x,t:m.sin(m.tau*(310*t+5*m.sin(39*t)*m.exp(-4*x)))*m.exp(-4*x))
save('boing_funny')
layer(0,.34,lambda x,t:m.tanh(3*m.sin(m.tau*t*(133-85*x)+1.7*m.sin(190*t)))*m.sin(m.pi*x)**.48)
pop(.3,440,.48)
save('fart_cute')
for t,d in ((0,.18),(.235,.51)):
    for f in (382,483,575):
        layer(t,d,lambda x,t:m.sin(m.pi*x)**.31*m.tanh(1.8*m.sin(m.tau*f*t*(.96+.04*min(1,x*6))+.23*m.sin(31*t))))
    rustle(t,d,.34)
save('train_horn')
for i,f in enumerate([738,988,1319,1661,1976,2637]):
    chime(i*.053,f,.92**i)
save('magic_sparkle')
for i,f in enumerate([523,659,784,1047]):
    chime(i*.097,f,.74)
    ring(i*.097,f*.5,.24,.59,0,.45)
for f in (523,784,1047,1319):
    chime(.45,f,.56,.96)
save('fanfare_short')
pop(0,529,.63)
chime(.054,1098,.44,.26)
save('step_jump')
