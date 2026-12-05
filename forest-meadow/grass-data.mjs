function half(value) {
 const exponent=(value>>10)&31, mantissa=value&1023;
 return (value&32768?-1:1)*(exponent===0?mantissa*2**-24:(1+mantissa/1024)*2**(exponent-15));
}
export function decodeGrass(buffer) {
 const header=new DataView(buffer);
 if(buffer.byteLength>=8&&header.getUint32(0,true)===0x32505247) {
  const count=header.getUint32(4,true);
  if(buffer.byteLength!==8+count*32) throw Error('草叶数据不完整');
  // The same packed records are stored by byte position to improve gzip compression.
  const planar=new Uint8Array(buffer,8),packed=new Uint8Array(4+count*32);
  new DataView(packed.buffer).setUint32(0,count,true);
  for(let lane=0;lane<32;lane++) {
   const start=lane*count;
   for(let i=0,dst=4+lane;i<count;i++,dst+=32) packed[dst]=planar[start+i];
  }
  buffer=packed.buffer;
 }
 const data=new DataView(buffer), count=data.getUint32(0,true);
 if(buffer.byteLength!==4+count*32) throw Error('草叶数据不完整');
 const values=new Float32Array(count*17), linear=[0,1,2,4,5,6,8,9,10];
 for(let i=0;i<count;i++) {
  const src=4+i*32, dst=i*17;
  for(let j=0;j<9;j++) values[dst+linear[j]]=half(data.getUint16(src+j*2,true));
  for(let j=0;j<3;j++) values[dst+12+j]=data.getFloat32(src+18+j*4,true);
  values[dst+15]=1; values[dst+16]=data.getUint8(src+30);
 }
 return values.buffer;
}
