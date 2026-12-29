import { until } from './stage.js';

const NEARLY = 14;

// Which part of the window has this colour. Works are drawn on a canvas, so
// only the picture itself tells whether someone really sees them.
export async function shareOfColour(page, colour) {
  const picture = (await page.screenshot({ scale: 'css' })).toString('base64');
  const paper = await page.context().browser().newPage();
  try {
    return await paper.evaluate(async ({ source, wanted, nearly }) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${source}`)).blob());
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d');
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      let seen = 0;
      for (let at = 0; at < data.length; at += 4) {
        if (wanted.every((part, index) => Math.abs(data[at + index] - part) <= nearly)) seen += 1;
      }
      return seen / (data.length / 4);
    }, { source: picture, wanted: colour, nearly: NEARLY });
  } finally {
    await paper.close();
  }
}

export const seesWork = (page, { name, colour }, share = 0.002) => until(
  `${name} is on the screen, on at least ${share * 100}% of it`,
  async () => await shareOfColour(page, colour) >= share,
);
