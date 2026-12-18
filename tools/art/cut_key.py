# 마젠타 배경 지우기: python tools/art/cut_key.py 원본.png 결과.webp 긴쪽px [none]
# 마젠타다움 m = min(R,B) - G 로 투명도를 정하고(허용 오차 있음), 가장자리의 분홍 번짐은 배경색을 빼서 되돌려요.
# 마지막 인자 none: 배경 지우기 없이 크기만 줄이기 (잔디판처럼 화면을 채우는 그림)
import sys
from PIL import Image
import numpy as np
src,dst,long=sys.argv[1],sys.argv[2],int(sys.argv[3]);keep=len(sys.argv)>4 and sys.argv[4]=='none'
im=Image.open(src).convert('RGBA')
if not keep:
  a=np.asarray(im).astype(np.float32);rgb=a[...,:3]
  edge=np.concatenate([rgb[:6].reshape(-1,3),rgb[-6:].reshape(-1,3),rgb[:,:6].reshape(-1,3),rgb[:,-6:].reshape(-1,3)])
  bg=np.median(edge,axis=0)                      # 이 그림의 배경 마젠타
  m=np.minimum(rgb[...,0],rgb[...,2])-rgb[...,1]
  HI,LO=175.0,70.0                               # m이 HI 넘으면 투명, LO 아래면 그대로
  al=np.clip((HI-m)/(HI-LO),0,1)
  out=np.zeros_like(a);nz=al>0
  # 반투명 가장자리: 관측색 = al*원래색 + (1-al)*배경 → 원래색 되돌리기
  out[...,:3][nz]=np.clip((rgb[nz]-bg*(1-al[nz,None]))/al[nz,None],0,255)
  # 남은 분홍기: R·B가 G보다 너무 크면 눌러 주기 (불투명 가장자리 한두 줄)
  r,g,b=out[...,0],out[...,1],out[...,2];spill=np.clip(np.minimum(r,b)-g-40,0,None)*(m>40)
  out[...,0]-=spill*.6;out[...,2]-=spill*.6
  out[...,3]=al*255
  im=Image.fromarray(np.clip(out,0,255).astype(np.uint8),'RGBA')
  bb=im.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox();im=im.crop(bb)
  w,h=im.size;pad=int(max(w,h)*.03);c=Image.new('RGBA',(w+pad*2,h+pad*2),(0,0,0,0));c.alpha_composite(im,(pad,pad));im=c
k=long/max(im.size);im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
im.save(dst,'WEBP',quality=88,method=6);print(dst,im.size)
