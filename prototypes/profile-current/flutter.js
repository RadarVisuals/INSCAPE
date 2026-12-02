// Red and green hold the two phases of a travelling wave. A neutral pixel
// leaves the source in place. Only the small displacement map is downsampled.
function makeWaveMap(image) {
  const scale = 128 / Math.max(image.naturalWidth,image.naturalHeight);
  const canvas = document.createElement('canvas');
  const w = canvas.width = Math.max(1,Math.round(image.naturalWidth*scale));
  const h = canvas.height = Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(image,0,0,w,h);
  const source = ctx.getImageData(0,0,w,h).data;
  const wave = ctx.createImageData(w,h);
  function alpha(x,y) {
    if (x<0 || y<0 || x>=w || y>=h) return 0;
    return source[4*(y*w+x)+3]/255;
  }
  for (let y=0;y<h;y++) {
    for (let x=0;x<w;x++) {
      let edge = 0;
      for (let r=1;r<=4;r++) {
        edge += 1-Math.min(alpha(x-r,y),alpha(x+r,y),alpha(x,y-r),alpha(x,y+r));
      }
      const v = (y+.5)/h, u = (x+.5)/w;
      const strength = edge*.25*(.19+.81*v);
      const phase = 23*v+12*u+1.6*Math.sin(7*u-9*v);
      const i = 4*(y*w+x);
      wave.data[i] = 128 + 126*strength*Math.cos(phase);
      wave.data[i+1] = 128 + 126*strength*Math.sin(phase);
      wave.data[i+3] = 255;
    }
  }
  ctx.putImageData(wave,0,0);
  return canvas.toDataURL('image/png');
}

export function createFlutter(filter) {
  const map = filter.querySelector('feImage');
  const rotate = filter.querySelector('feColorMatrix');
  const displace = filter.querySelector('feDisplacementMap');
  let source, previousPhase, previousAmount;
  return function flutter(image, phase, amount) {
    if (!amount || !image.naturalWidth) {
      image.classList.remove('fluttering');
      return;
    }
    if (source !== image) {
      map.setAttribute('href',makeWaveMap(image));
      source = image;
    }
    if (phase !== previousPhase) {
      const c = Math.cos(phase*1.35), s = Math.sin(phase*1.35);
      // Subtract the encoded neutral (128/255) before rotating the vectors.
      const neutral = 128/255;
      rotate.setAttribute('values',[
        c,-s,0,0,.5-(c-s)*neutral,
        .56*s,.56*c,0,0,.5-.56*(s+c)*neutral,
        0,0,0,0,0, 0,0,0,0,1,
      ].join(' '));
      previousPhase = phase;
    }
    if (amount !== previousAmount) {
      displace.setAttribute('scale',String(.009*amount/100));
      previousAmount = amount;
    }
    image.classList.add('fluttering');
  };
}
