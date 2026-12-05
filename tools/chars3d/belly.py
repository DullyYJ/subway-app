# 두덩 배 그림(s495, YJ: "두덩이 팔이 따로 있는데 몸 양쪽에 팔이 또 붙어 있어") — 원본 2D 그림의 배 부분에는 팔 · 손 · 삽이 그려져 있어,
# 3D 팔과 겹쳐 팔이 두 쌍으로 보였다. 그림 대신 팔이 없는 깨끗한 배(밝은 타원 + 아래로 어두워지는 색 + 잔 털결)를 만든다. 크기는 prep_tex 의 dudung_belly 와 같다(원본 crop 2배).
import numpy as np
from PIL import Image, ImageFilter
def make():
    W,H=220,192
    cx,cy,rx,ry=104,104,66,68
    ys,xs=np.mgrid[0:H,0:W].astype(float)
    d=np.sqrt(((xs-cx)/rx)**2+((ys-cy)/ry)**2)
    top=np.array([196,160,128.]); bot=np.array([158,120,90.]); rim=np.array([128,96,70.])
    t=np.clip((ys-(cy-ry))/(2*ry),0,1)[...,None]
    col=top*(1-t)+bot*t
    col=col+np.exp(-(((xs-(cx-14))/40)**2+((ys-(cy-26))/34)**2))[...,None]*14
    edge=np.clip((d-0.80)/0.2,0,1)[...,None]
    col=col*(1-edge*0.55)+rim*(edge*0.55)
    rng=np.random.default_rng(7); n=rng.normal(0,1,(H,W)); n=np.array(Image.fromarray(((n*20)+128).clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(float)-128
    col=col+n[...,None]*0.35
    al=np.clip((1.0-d)/0.08,0,1)*255                     # 배 밖은 투명 — 몸통 털색이 그대로 보인다
    return Image.fromarray(np.dstack([col.clip(0,255),al]).astype(np.uint8),'RGBA')
if __name__=='__main__':
    import sys; make().save(sys.argv[1] if len(sys.argv)>1 else 'dudung_belly.png')
