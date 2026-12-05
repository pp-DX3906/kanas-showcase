function half(value) {
 const exponent=(value>>10)&31, mantissa=value&1023;
 return (value&32768?-1:1)*(exponent===0?mantissa*2**-24:(1+mantissa/1024)*2**(exponent-15));
}
export function decodeGrass(buffer) {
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
