let transformersPipeline;

async function getPipeline(task, model) {
  if (!transformersPipeline) {
    try {
      const { pipeline } = await import('@huggingface/transformers');
      transformersPipeline = pipeline;
    } catch {
      return null;
    }
  }
  try {
    const pipe = await transformersPipeline(task, model, { device: 'cpu' });
    return pipe;
  } catch {
    return null;
  }
}

export async function describeImageFlorence2(imageBuffer) {
  try {
    const pipe = await getPipeline('image-to-text', 'onnx-community/Florence-2-base');
    if (!pipe) throw new Error('Florence-2 pipeline unavailable');
    const base64 = imageBuffer.toString('base64');
    const result = await pipe(base64, {
      prompt: '<CAPTION>',
      max_new_tokens: 200,
    });
    return result?.[0]?.generated_text || '';
  } catch (error) {
    console.warn('Florence-2 caption failed:', error.message);
    return null;
  }
}

export async function ocrImageFlorence2(imageBuffer) {
  try {
    const pipe = await getPipeline('image-to-text', 'onnx-community/Florence-2-base');
    if (!pipe) throw new Error('Florence-2 pipeline unavailable');
    const base64 = imageBuffer.toString('base64');
    const result = await pipe(base64, {
      prompt: '<OCR>',
      max_new_tokens: 500,
    });
    return result?.[0]?.generated_text || '';
  } catch (error) {
    console.warn('Florence-2 OCR failed:', error.message);
    return null;
  }
}

export async function describeImageDetailFlorence2(imageBuffer) {
  try {
    const pipe = await getPipeline('image-to-text', 'onnx-community/Florence-2-base');
    if (!pipe) throw new Error('Florence-2 pipeline unavailable');
    const base64 = imageBuffer.toString('base64');
    const result = await pipe(base64, {
      prompt: '<DETAILED_CAPTION>',
      max_new_tokens: 300,
    });
    return result?.[0]?.generated_text || '';
  } catch (error) {
    console.warn('Florence-2 detailed caption failed:', error.message);
    return null;
  }
}

export async function processImageWithFlorence2(imageBuffer) {
  const florenceResults = await Promise.allSettled([
    describeImageFlorence2(imageBuffer),
    ocrImageFlorence2(imageBuffer),
    describeImageDetailFlorence2(imageBuffer),
  ]);

  const parts = [];
  const caption = florenceResults[0].status === 'fulfilled' && florenceResults[0].value
    ? florenceResults[0].value : null;
  const ocr = florenceResults[1].status === 'fulfilled' && florenceResults[1].value
    ? florenceResults[1].value : null;
  const detail = florenceResults[2].status === 'fulfilled' && florenceResults[2].value
    ? florenceResults[2].value : null;

  if (caption) parts.push(`[Florence-2 Caption]: ${caption}`);
  if (detail) parts.push(`[Florence-2 Detail]: ${detail}`);
  if (ocr) parts.push(`[Florence-2 OCR]: ${ocr}`);

  return {
    caption: caption || '',
    ocr: ocr || '',
    description: detail || caption || '',
    text: parts.join('\n\n'),
    usedFlorence2: parts.length > 0,
  };
}
