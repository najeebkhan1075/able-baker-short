# Able and Baker (1959) picture/sound timeline. DUR is measured voice.wav.
import json, os, wave
FPS=30
_HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(_HERE)
VOICE=os.path.join(ROOT,"voice","voice.wav")
def _voice_dur():
    with wave.open(VOICE,"rb") as w: return w.getnframes()/w.getframerate()
DUR=_voice_dur(); TOTAL=int(round(DUR*FPS)); fr=lambda f:f/FPS
WORDS=json.load(open(os.path.join(ROOT,"voice","words.json"),encoding="utf-8"))
def word_start(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["start"])
def word_end(word,occurrence=0):
    return float([w for w in WORDS if w["word"]==word][occurrence]["end"])
# sentence starts from sentences.json (17 sentences, 14 shots)
SENT={0:0.0,1:4.908,2:10.308,3:13.194,4:15.587,5:20.686,6:24.938,7:28.562,8:32.595,9:34.825,10:38.038,11:41.416,12:45.695,13:50.876,14:55.128,15:58.834,16:60.708}
HOOK_END=SENT[1]; SETTING_END=SENT[2]
ALIVE=2.968; ABLE=SENT[2]; BAKER=SENT[3]; CAPSULE=16.58; SURVIVAL=22.794
LAUNCH=25.962; WEIGHTLESS=31.182; BALL=33.215; GRAVITY=36.683
LUCKILY=SENT[11]; SPLASH=42.649; UNLUCKY=SENT[12]; LETTERS=SENT[13]
PROVED=55.714; SHEPARD=SENT[15]; HEROES=63.126; END=DUR
QUAKE=UNLUCKY; RETURN=LETTERS; BOWL_ANALOGY=SENT[8]; AFTER=SENT[14]; LAKE=SENT[16]
SECTIONS=[("hook",0.0,HOOK_END),("setting",HOOK_END,SETTING_END),("action",SETTING_END,SENT[5]),
 ("memorial",SENT[5],SENT[6]),("launch",SENT[6],SENT[7]),("space",SENT[7],SENT[10]),
 ("reentry",SENT[10],LUCKILY),("splash",LUCKILY,QUAKE),("dropout",QUAKE,RETURN),
 ("letters",RETURN,AFTER),("proof",AFTER,LAKE),("callback",LAKE,DUR)]
def words(path): return json.load(open(path,encoding="utf-8"))
