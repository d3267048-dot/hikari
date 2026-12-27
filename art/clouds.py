# painted cumulus panorama, wraps horizontally. R = light from above, G = density
import numpy as np, cv2
W,H=2048,512; SS=2; w,h=W*SS,H*SS; R=np.random.default_rng(12)
hgt=np.full((h,w),-1e3,np.float32); lit=np.zeros((h,w),np.float32); 
def fbm(sc,seed,oc=5):
    r=np.random.default_rng(seed); o=np.zeros((h,w),np.float32); a=1.; t=0
    for i in range(oc):
        nx=max(2,int(sc*2**i)); ny=max(2,nx*h//w); g=r.random((ny,nx),np.float32); g=np.concatenate([g[:, -2:],g,g[:, :2]],1); k=w/nx
        b=cv2.resize(g,(int(round((nx+4)*k)),h),interpolation=cv2.INTER_CUBIC)[:,int(round(2*k)):int(round(2*k))+w]; o+=a*(b-.5); t+=a; a*=.5
    return o/t
dx=fbm(40,1)*70+fbm(160,5,3)*26; dy=fbm(40,2)*46+fbm(160,6,3)*18
YY,XX=np.mgrid[0:h,0:w].astype(np.float32); XX=XX+dx; YY=YY+dy
def puff(cx,cy,r,base):
    for ox in (-w,0,w):
        x0,x1=int(max(0,cx+ox-r-90)),int(min(w,cx+ox+r+90))
        if x1<=x0: continue
        y0,y1=int(max(0,cy-r-90)),int(min(h,min(base+8*SS,cy+r+90)))
        if y1<=y0: continue
        X=(XX[y0:y1,x0:x1]-cx-ox)/r; Y=(YY[y0:y1,x0:x1]-cy)/r; d=1-X*X-Y*Y
        z=np.where(d>0,np.sqrt(np.maximum(d,0))*r,-1e3)
        soft=np.clip((base-YY[y0:y1,x0:x1])/(9*SS),-1,0)*400; z=z+soft
        L=np.clip(.52-Y*.50+np.sqrt(np.maximum(d,0))*.10-X*.10,0,1)
        m=z>hgt[y0:y1,x0:x1]; hgt[y0:y1,x0:x1][m]=z[m]; lit[y0:y1,x0:x1][m]=L[m]
def cumulus(cx,base,width,height):
    n=int(26+width/14)
    for i in range(n):
        t=R.random()*2-1; env=(1-abs(t)**1.7); r=width*(.10+.13*R.random())*(.55+.6*env)/1.0; r=min(r,height*.62)
        cy=base-R.random()**.8*env*height+r*.15; puff(cx+t*width*.5,min(cy,base-r*.35),r,base)
    for i in range(int(n*1.6)):
        t=R.random()*2-1; env=(1-abs(t)**1.7); r=width*(.035+.05*R.random()); cy=base-env*height*(.55+.6*R.random()); puff(cx+t*width*.5,min(cy,base-r),r,base)
# far low row, middle towers, a few high ones
for i in range(11): cumulus(R.random()*w,h*(.93+.03*R.random()),SS*(90+150*R.random()),SS*(24+34*R.random()))
for cx in np.linspace(0,1,4,endpoint=False): cumulus((cx+.04*R.random())*w,h*(.80+.07*R.random()),SS*(210+150*R.random()),SS*(95+85*R.random()))
for i in range(4): cumulus(R.random()*w,h*(.46+.14*R.random()),SS*(130+130*R.random()),SS*(34+34*R.random()))
a=np.clip(hgt/(10*SS)+.35,0,1); a=np.where(hgt<-500,0,a)
g=cv2.GaussianBlur(a,(0,0),1.6*SS); a=np.maximum(np.clip(a,0,1)*.0+g,0)
wis=np.clip((fbm(6,33,6)*1.0+cv2.resize(fbm(6,33,6),(w,h))*.2-.12)*2.2,0,1)*np.clip((h*.62-YY)/(h*.3),0,1)*.42 # thin high veils
base_sh=cv2.GaussianBlur(lit,(0,0),1.1*SS)
r=np.clip((base_sh-.5)*1.35+.56,0,1); r=np.where(a>.02,r,.75)
a=np.maximum(a,wis)
o=np.dstack([np.zeros_like(a),a,r])*255
o=cv2.resize(o.astype(np.uint8),(W,H),interpolation=cv2.INTER_AREA); cv2.imwrite('models/clouds.webp',o,[cv2.IMWRITE_WEBP_QUALITY,90]); 
