// SPDX-License-Identifier: AGPL-3.0-only
// Browser port of Mobile Maia 2.8 BoardScanCore.kt (696ade1f...), itself an
// Open Board Scanner port. Preserve pixel coordinates, preprocessing and decode.
export const SIZE=256;
const fail=()=>{throw new Error('no_board');};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const pack=(r,g,b)=>(clamp(Math.round(r),0,255)<<16)|(clamp(Math.round(g),0,255)<<8)|clamp(Math.round(b),0,255);
export function validateImage(image){
  const {width:w,height:h,rgb}=image;
  if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w>1600||h>1600||!(rgb instanceof Uint32Array)||rgb.length!==w*h)throw new Error('scan_read_failed');
  let low=255,high=0;
  for(let i=0;i<rgb.length;i+=Math.max(1,Math.floor(rgb.length/16384))){const p=rgb[i],l=Math.floor(((p>>16&255)*77+(p>>8&255)*150+(p&255)*29)/256);low=Math.min(low,l);high=Math.max(high,l);}
  if(high-low<12)fail();
}
export function validateCorners(corners,image){
  if(corners.length!==4)fail();const limit=Math.max(image.width,image.height);
  if(!corners.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=-limit&&p.x<=image.width+limit&&p.y>=-limit&&p.y<=image.height+limit))fail();
  for(let i=0;i<4;i++){const a=corners[i],b=corners[(i+1)%4],c=corners[(i+2)%4];if((b.x-a.x)*(c.y-b.y)-(b.y-a.y)*(c.x-b.x)<=1)fail();}
  const area=Math.abs(corners.reduce((sum,p,i)=>sum+p.x*corners[(i+1)%4].y-corners[(i+1)%4].x*p.y,0))/2;
  if(area<64)fail();
}
export function chw(image){
  const n=image.rgb.length,out=new Float32Array(n*3);
  for(let i=0;i<n;i++){const p=image.rgb[i];out[i]=p>>16&255;out[n+i]=p>>8&255;out[n*2+i]=p&255;}return out;
}
export function sample(image,x,y,replicate){
  const ix=Math.floor(x),iy=Math.floor(y),fx=Math.round((x-ix)*32)/32,fy=Math.round((y-iy)*32)/32;
  let r=0,g=0,b=0;
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
    let sx=ix+dx,sy=iy+dy;if(replicate){sx=clamp(sx,0,image.width-1);sy=clamp(sy,0,image.height-1);}
    if(sx<0||sy<0||sx>=image.width||sy>=image.height)continue;
    const p=image.rgb[sy*image.width+sx],a=(dx?fx:1-fx)*(dy?fy:1-fy);r+=(p>>16&255)*a;g+=(p>>8&255)*a;b+=(p&255)*a;
  }return pack(r,g,b);
}
export function resizeArea(image,scale){
  const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale)),out=new Uint32Array(w*h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const x0=x/scale,x1=Math.min(image.width,(x+1)/scale),y0=y/scale,y1=Math.min(image.height,(y+1)/scale);
    let r=0,g=0,b=0,weight=0;
    for(let sy=Math.floor(y0);sy<Math.ceil(y1);sy++)for(let sx=Math.floor(x0);sx<Math.ceil(x1);sx++){
      if(sx<0||sy<0||sx>=image.width||sy>=image.height)continue;
      const a=(Math.min(x1,sx+1)-Math.max(x0,sx))*(Math.min(y1,sy+1)-Math.max(y0,sy)),p=image.rgb[sy*image.width+sx];
      r+=(p>>16&255)*a;g+=(p>>8&255)*a;b+=(p&255)*a;weight+=a;
    }out[y*w+x]=weight?pack(r/weight,g/weight,b/weight):0;
  }return {width:w,height:h,rgb:out};
}
export function windowImage(source,cx,cy,side){
  const scale=SIZE/side;let image=source,shrink=1;
  if(scale<.6){shrink=scale*1.25;image=resizeArea(source,shrink);}
  const out=new Uint32Array(SIZE*SIZE);
  for(let i=0;i<out.length;i++){const x=cx+(i%SIZE-(SIZE-1)/2)/scale,y=cy+(Math.floor(i/SIZE)-(SIZE-1)/2)/scale;out[i]=sample(image,(x+.5)*shrink-.5,(y+.5)*shrink-.5,false);}
  return {width:SIZE,height:SIZE,rgb:out};
}
export function blur(image,sigma){
  const radius=clamp(Math.ceil(sigma*3),1,48),kernel=new Float64Array(radius*2+1);
  let total=0;for(let i=0;i<kernel.length;i++){kernel[i]=Math.exp(-((i-radius)**2)/(2*sigma*sigma));total+=kernel[i];}for(let i=0;i<kernel.length;i++)kernel[i]/=total;
  const horizontal=new Float32Array(image.rgb.length*3),out=new Uint32Array(image.rgb.length);
  function reflect(v,size){if(size===1)return 0;while(v<0||v>=size)v=v<0?-v:size*2-v-2;return v;}
  for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++)for(let k=-radius;k<=radius;k++){
    const p=image.rgb[y*image.width+reflect(x+k,image.width)],at=(y*image.width+x)*3,a=kernel[k+radius];
    horizontal[at]+=Math.fround((p>>16&255)*a);horizontal[at+1]+=Math.fround((p>>8&255)*a);horizontal[at+2]+=Math.fround((p&255)*a);
  }
  for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
    let r=0,g=0,b=0;for(let k=-radius;k<=radius;k++){const at=(reflect(y+k,image.height)*image.width+x)*3,a=kernel[k+radius];r+=horizontal[at]*a;g+=horizontal[at+1]*a;b+=horizontal[at+2]*a;}out[y*image.width+x]=pack(r,g,b);
  }return {width:image.width,height:image.height,rgb:out};
}
export function rectify(source,corners){
  const edge=Math.hypot(corners[1].x-corners[0].x,corners[1].y-corners[0].y),image=edge>SIZE*1.5?blur(source,edge/SIZE*.5):source;
  const target=[[-.5,-.5],[SIZE-.5,-.5],[SIZE-.5,SIZE-.5],[-.5,SIZE-.5]],m=[];
  for(let i=0;i<4;i++){const [x,y]=target[i],{x:u,y:v}=corners[i];m.push([x,y,1,0,0,0,-u*x,-u*y,u],[0,0,0,x,y,1,-v*x,-v*y,v]);}
  for(let col=0;col<8;col++){
    let pivot=col;for(let row=col+1;row<8;row++)if(Math.abs(m[row][col])>Math.abs(m[pivot][col]))pivot=row;
    [m[col],m[pivot]]=[m[pivot],m[col]];const divisor=m[col][col];if(Math.abs(divisor)<=1e-10)fail();
    for(let j=col;j<=8;j++)m[col][j]/=divisor;
    for(let row=0;row<8;row++)if(row!==col){const factor=m[row][col];for(let j=col;j<=8;j++)m[row][j]-=factor*m[col][j];}
  }
  const h=m.map(row=>row[8]),out=new Uint32Array(SIZE*SIZE);
  for(let i=0;i<out.length;i++){
    const x=i%SIZE,y=Math.floor(i/SIZE),d=h[6]*x+h[7]*y+1;if(Math.abs(d)<=1e-10)fail();
    out[i]=sample(image,(h[0]*x+h[1]*y+h[2])/d,(h[3]*x+h[4]*y+h[5])/d,true);
  }return {width:SIZE,height:SIZE,rgb:out};
}
export function rotatedIndex(row,col,turns,size){
  switch((turns%4+4)%4){case 0:return row*size+col;case 1:return col*size+size-1-row;case 2:return(size-1-row)*size+size-1-col;default:return(size-1-col)*size+row;}
}
export function rotate(image,turns){return {width:SIZE,height:SIZE,rgb:Uint32Array.from(image.rgb,(_,i)=>image.rgb[rotatedIndex(Math.floor(i/SIZE),i%SIZE,turns,SIZE)])};}
function softmax(values){const max=Math.max(...values),exps=Array.from(values,x=>Math.exp(Math.fround(x-max))),sum=exps.reduce((a,b)=>a+b,0);return Float32Array.from(exps,x=>x/sum);}
export function placement(grid){
  if(grid.length!==64||!Array.from(grid).every(v=>Number.isInteger(v)&&v>=0&&v<=12))throw new Error('scan_read_failed');
  const symbols=' PNBRQKpnbrqk',rows=[];
  for(let row=0;row<8;row++){let text='',gap=0;for(let col=0;col<8;col++){const v=grid[row*8+col];if(v===0)gap++;else{if(gap)text+=gap;gap=0;text+=symbols[v];}}if(gap)text+=gap;rows.push(text);}return rows.join('/');
}
export function decode(squares,rotation,white,corners){
  if(squares.length!==4*13*64||rotation.length!==16||white.length!==4||![...squares,...rotation,...white].every(Number.isFinite))throw new Error('scan_read_failed');
  const average=new Float32Array(13*64),orientation=new Float32Array(4);
  for(let batch=0;batch<4;batch++){
    for(let i=0;i<64;i++){const values=softmax(Array.from({length:13},(_,c)=>squares[batch*13*64+c*64+i])),source=rotatedIndex(Math.floor(i/8),i%8,batch,8);for(let c=0;c<13;c++)average[c*64+source]+=values[c]/4;}
    const p=softmax(rotation.slice(batch*4,batch*4+4));for(let c=0;c<4;c++)orientation[(c+batch)%4]+=p[c]/4;
  }
  const turns=orientation.indexOf(Math.max(...orientation)),whiteAtBottom=Array.from(white,x=>1/(1+Math.exp(-x))).reduce((a,b)=>a+b,0)>=2;
  const confidence=new Float32Array(64),grid=new Uint8Array(64);
  for(let i=0;i<64;i++){const upright=whiteAtBottom?i:63-i,source=rotatedIndex(Math.floor(upright/8),upright%8,turns,8);let best=0;for(let c=1;c<13;c++)if(average[c*64+source]>average[best*64+source])best=c;confidence[i]=average[best*64+source];grid[i]=best;}
  return {placement:placement(grid),turns,whiteAtBottom,corners,confidence:Array.from(confidence)};
}
// Sessions/tensors are injected so the same pipeline is verified with native
// fixtures, upstream CPU Wasm and the isolated scanner runtime.
export async function scan(image,{finder,reader,tensor,stage=()=>{}}){
  validateImage(image);let cx=(image.width-1)/2,cy=(image.height-1)/2,side=Math.max(image.width,image.height)*1.12,corners;
  stage('finding_board');
  for(let pass=0;pass<2;pass++){
    const input=tensor(chw(windowImage(image,cx,cy,side)),[1,3,SIZE,SIZE]);let outputs;
    try{
      outputs=await finder.run({image:input});const present=outputs.present.data[0],values=outputs.corners.data;
      if(!Number.isFinite(present)||present<=0||values.length!==8||!Array.from(values).every(Number.isFinite))fail();
      corners=Array.from({length:4},(_,i)=>({x:cx+(values[i*2]-.5)*side,y:cy+(values[i*2+1]-.5)*side}));
    }finally{input.dispose();if(outputs)for(const t of Object.values(outputs))t.dispose();}
    validateCorners(corners,image);const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);cx=(left+right)/2;cy=(top+bottom)/2;side=Math.max(right-left,bottom-top,8)*1.35;
  }
  stage('preparing_board');const crop=rectify(image,corners),batch=new Float32Array(4*3*SIZE*SIZE);
  for(let turn=0;turn<4;turn++)batch.set(chw(rotate(crop,turn)),turn*3*SIZE*SIZE);
  stage('reading_pieces');const input=tensor(batch,[4,3,SIZE,SIZE]);let outputs;
  try{outputs=await reader.run({image:input});return decode(outputs.squares.data,outputs.rotation.data,outputs.white_at_bottom.data,corners);}
  finally{input.dispose();if(outputs)for(const t of Object.values(outputs))t.dispose();}
}
