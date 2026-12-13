// SPDX-License-Identifier: AGPL-3.0-only
export const MAX_BYTES=16*1024*1024,MAX_PIXELS=24_000_000,MAX_SIDE=1288;
// Inspect dimensions before asking a browser to decode a potentially huge image.
export function dimensions(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(bytes.length>=24&&view.getUint32(0)===0x89504e47&&view.getUint32(4)===0x0d0a1a0a)return [view.getUint32(16),view.getUint32(20)];
  if(bytes[0]===0xff&&bytes[1]===0xd8){let p=2;while(p+4<=bytes.length){if(bytes[p++]!==255)break;while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===0xd9||marker===0xda)break;if(marker===1||marker>=0xd0&&marker<=0xd7)continue;const length=view.getUint16(p);if(length<2||p+length>bytes.length)break;if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=7)return [view.getUint16(p+5),view.getUint16(p+3)];p+=length;}}
  if(bytes.length>=30&&view.getUint32(0)===0x52494646&&view.getUint32(8)===0x57454250){
    const type=view.getUint32(12);
    if(type===0x56503858)return [1+bytes[24]+(bytes[25]<<8)+(bytes[26]<<16),1+bytes[27]+(bytes[28]<<8)+(bytes[29]<<16)];
    if(type===0x56503820&&bytes[23]===0x9d&&bytes[24]===1&&bytes[25]===0x2a)return [view.getUint16(26,true)&16383,view.getUint16(28,true)&16383];
    if(type===0x5650384c&&bytes[20]===0x2f){const bits=view.getUint32(21,true);return [(bits&16383)+1,((bits>>>14)&16383)+1];}
  }
  throw new Error('scan_read_failed');
}
export function jpegOrientation(bytes){
  if(bytes[0]!==255||bytes[1]!==216)return 1;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let p=2;
  try{while(p+4<=bytes.length){if(bytes[p++]!==255)return 1;while(bytes[p]===255)p++;const marker=bytes[p++];if(marker===0xda||marker===0xd9)return 1;const length=view.getUint16(p);if(length<2||p+length>bytes.length)return 1;
    if(marker===0xe1&&length>=16&&view.getUint32(p+2)===0x45786966&&view.getUint16(p+6)===0){const base=p+8,end=p+length,little=view.getUint16(base)===0x4949;if(!little&&view.getUint16(base)!==0x4d4d)return 1;if(view.getUint16(base+2,little)!==42)return 1;const dir=base+view.getUint32(base+4,little);if(dir+2>end)return 1;const count=view.getUint16(dir,little);for(let i=0;i<count;i++){const at=dir+2+i*12;if(at+12>end)return 1;if(view.getUint16(at,little)===0x112&&view.getUint16(at+2,little)===3&&view.getUint32(at+4,little)===1){const orientation=view.getUint16(at+8,little);return orientation>=1&&orientation<=8?orientation:1;}}}
    p+=length;
  }}catch{}return 1;
}
export function checkDimensions(width,height){if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>32768||height>32768||width*height>MAX_PIXELS)throw new Error('scan_too_large');}
export async function pixels(photo,signal){
  const bytes=new Uint8Array(await photo.blob.arrayBuffer());const [width,height]=dimensions(bytes);checkDimensions(width,height);
  if(signal.aborted)throw new Error('scan_canceled');
  const scale=Math.min(1,MAX_SIDE/Math.max(width,height)),swap=jpegOrientation(bytes)>=5;
  const targetWidth=Math.max(1,Math.round((swap?height:width)*scale)),targetHeight=Math.max(1,Math.round((swap?width:height)*scale));
  let image,cleanup=()=>{};
  try{
    if(globalThis.createImageBitmap){try{image=await createImageBitmap(photo.blob,{imageOrientation:'from-image',resizeWidth:targetWidth,resizeHeight:targetHeight});cleanup=()=>image.close();}catch{}}
    if(!image){image=new Image();image.decoding='async';await new Promise((ok,no)=>{const abort=()=>{image.src='';no(new Error('scan_canceled'));};image.onload=()=>{signal.removeEventListener('abort',abort);ok();};image.onerror=()=>{signal.removeEventListener('abort',abort);no(new Error('scan_read_failed'));};signal.addEventListener('abort',abort,{once:true});image.src=photo.url;});cleanup=()=>{image.src='';};}
    if(signal.aborted)throw new Error('scan_canceled');
    // The decoded orientation may swap width and height. Size from the actual
    // oriented image, never rotate an EXIF-corrected browser image a second time.
    const w=image.width,h=image.height,s=Math.min(1,MAX_SIDE/Math.max(w,h));
    const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*s));canvas.height=Math.max(1,Math.round(h*s));
    try{const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data,rgb=new Uint32Array(canvas.width*canvas.height);
      for(let i=0;i<rgb.length;i++)rgb[i]=rgba[i*4]<<16|rgba[i*4+1]<<8|rgba[i*4+2];return {width:canvas.width,height:canvas.height,rgb};
    }finally{canvas.width=canvas.height=1;}
  }finally{cleanup();}
}
// The Flutter photo preview must use the bounded image too: cacheWidth is not
// a reliable decode limit on the web. Keep no full-camera-resolution URL alive
// while Flutter and ORT are displaying/reading the same photo.
export async function preparePhoto(blob,signal){
  const temporary=URL.createObjectURL(blob);let image;
  try{image=await pixels({blob,url:temporary},signal);}finally{URL.revokeObjectURL(temporary);}
  if(signal.aborted)throw new Error('scan_canceled');
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  try{
    const ctx=canvas.getContext('2d'),rgba=ctx.createImageData(image.width,image.height);
    for(let i=0;i<image.rgb.length;i++){const p=image.rgb[i];rgba.data[i*4]=p>>16&255;rgba.data[i*4+1]=p>>8&255;rgba.data[i*4+2]=p&255;rgba.data[i*4+3]=255;}
    ctx.putImageData(rgba,0,0);
    const preview=await new Promise((ok,no)=>canvas.toBlob(value=>value?ok(value):no(new Error('scan_read_failed')),'image/png'));
    if(signal.aborted)throw new Error('scan_canceled');
    return {blob:preview,url:URL.createObjectURL(preview),image};
  }finally{canvas.width=canvas.height=1;}
}
