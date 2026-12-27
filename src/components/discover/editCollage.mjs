// Product photos only. No crop, synthetic substitutions, uploads or automatic sends.
export function frames(n) {
  if(!Number.isInteger(n)||n<1||n>5) throw Error("photo count");
  const result=[];
  const rows=[[1,1260]], plans=[null,rows,[[2,1260]],[[1,770],[2,480]],[[1,830],[3,420]],[[1,600],[2,350],[2,290]]];
  let y=20;
  for(const [count,height] of plans[n]){
    const width=(1040-10*(count-1))/count;
    for(let i=0;i<count;i++)result.push([20+i*(width+10),y,width,height]);
    y+=height+10;
  }
  return result;
}
export async function collage(urls){
  const images=await Promise.all([...new Set(urls)].slice(0,5).map(async url=>{
    const im=new Image();
    im.crossOrigin="anonymous";
    im.referrerPolicy="no-referrer";
    im.src=url;
    await im.decode();
    if(Math.min(im.naturalWidth,im.naturalHeight)<180)throw Error("resolution");
    return im;
  }));
  const canvas=document.createElement("canvas");
  canvas.width=1080;canvas.height=1350;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#f8f7f3";ctx.fillRect(0,0,1080,1350);
  frames(images.length).forEach(([x,y,w,h],i)=>{
    const im=images[i],scale=Math.min(w/im.naturalWidth,h/im.naturalHeight);
    const a=im.naturalWidth*scale,b=im.naturalHeight*scale;
    ctx.drawImage(im,x+(w-a)/2,y+(h-b)/2,a,b);
  });
  ctx.fillStyle="#22201e";ctx.textAlign="center";ctx.font="600 23px sans-serif";
  ctx.fillText("LIKELINK    /    THE DAILY EDIT",540,1325);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("encoding")),"image/jpeg",0.94));
}
