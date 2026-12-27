// Public examples for the community edition. Each image task may use its own connection.
export function presets() {
  return {
    qwen: {
      label: trUI('Qwen · Beijing', '阿里云百炼 · 北京'),
      info: trUI(
        'Use a Beijing key with model access. For other regions select Custom API.',
        '填写已开通相应模型的北京地域密钥。其他地域请用自定义接口。',
      ),
      link: 'https://help.aliyun.com/zh/model-studio/get-api-key',
      how: trUI('Get a Bailian key ↗', '获取百炼密钥 ↗'),
      endpoint: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      fast: 'qwen-flash',
      deep: 'qwen-plus',
      translation: 'qwen-plus',
      bilingual: 'qwen-plus',
      formula: 'qwen3-vl-plus',
      chart: 'qwen3-vl-plus',
    },
    openai: {
      label: 'OpenAI',
      info: trUI(
        'Use an API project key with model access and billing enabled. For sensitive files, use the local app.',
        '需要已开通模型权限和计费的 API 项目密钥。私密文档建议使用本机版。',
      ),
      link: 'https://platform.openai.com/api-keys',
      how: trUI('Get an API key ↗', '获取 API 密钥 ↗'),
      endpoint: 'https://api.openai.com/v1',
      fast: 'gpt-5.4-mini',
      deep: 'gpt-5.4',
      translation: 'gpt-5.4-mini',
      bilingual: 'gpt-5.4',
      formula: 'gpt-5.4-mini',
      chart: 'gpt-5.4-mini',
    },
    ollama: {
      label: trUI('Ollama · On device', 'Ollama · 本机模型'),
      info: trUI(
        'Start Ollama on this computer. Install the model with the command below or enter one already installed.',
        '先在这台电脑启动 Ollama，运行下方命令安装模型，或填写已安装的模型名。',
      ),
      link: 'https://ollama.com/library/qwen3-vl:4b',
      how: trUI('Model page ↗', '查看模型 ↗'),
      endpoint: 'http://127.0.0.1:11434/v1',
      fast: 'qwen3-vl:4b',
      deep: 'qwen3-vl:4b',
      translation: 'qwen3-vl:4b',
      bilingual: 'qwen3-vl:4b',
      formula: 'qwen3-vl:4b',
      chart: 'qwen3-vl:4b',
    },
    custom: {
      label: trUI('Custom API', '自定义接口'),
      info: trUI(
        'Use a Chat Completions compatible endpoint. For text-only models, leave both image fields empty.',
        '使用兼容 Chat Completions 的接口。只用文字模型时，留空两个图片模型。',
      ),
      endpoint: '',
      fast: '',
      deep: '',
      translation: '',
      bilingual: '',
      formula: '',
      chart: '',
    },
  };
}

export function roles() {
  return [
    ['fast', trUI('Quick chat', '快速问答'), trUI('Short questions about a page', '解释概念、询问当前页')],
    [
      'deep',
      trUI('In-depth chat', '深度问答'),
      trUI('Methods, evidence and the reading guide', '研究方法、证据和辅助导读'),
    ],
    ['translation', trUI('Live translation', '实时划译'), trUI('Selected passages', '划选的短段落')],
    [
      'bilingual',
      trUI('Bilingual reading', '双语阅读'),
      trUI('Full pages and translation only', '整页双语和仅译文'),
    ],
    ['formula', trUI('Equation OCR', '公式识别'), trUI('Equation images to LaTeX', '公式图片转 LaTeX')],
    ['chart', trUI('Chart reading', '图表解读'), trUI('Visual questions and scans', '图表问答与扫描页')],
  ];
}
export const imageRoles = ['formula', 'chart'];
export function modelFor(s, role) {
  if (imageRoles.includes(role)) return s[role];
  if (role === 'bilingual') return s.bilingual || s.translation || s.fast;
  if (role === 'deep' || role === 'translation') return s[role] || s.fast;
  return s.fast;
}

export function supportsImages(id) {
  return (
    !!id &&
    !/^(?:qwen-(?:flash|plus|max|turbo)(?:-latest)?|deepseek-(?:chat|reasoner)|gpt-3\.5-turbo)$/i.test(id)
  );
}

export function visionWarning() {
  return trUI(
    'Set an image-capable model for this task. No image was sent. Pasting LaTeX still works offline.',
    '请为这项功能设置能读图的模型。图片未发送，粘贴 LaTeX 仍可离线使用。',
  );
}

// Synthetic challenges contain no paper, selection, library data or conversation history.
function sampleImage(formula) {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 300;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 600, 300);
  c.fillStyle = '#111';
  c.textAlign = 'center';
  if (formula) {
    c.font = 'italic 96px Georgia, serif';
    c.fillText('x', 148, 183);
    c.font = '54px Georgia, serif';
    c.fillText('2', 191, 120);
    c.font = '88px Georgia, serif';
    c.fillText('+ 7 = 16', 368, 184);
  } else {
    c.fillStyle = '#931b36';
    c.font = 'bold 35px sans-serif';
    for (const [i, h] of [82, 184, 128].entries()) {
      c.fillRect(74 + i * 180, 223 - h, 92, h);
      c.fillText('ABC'[i], 120 + i * 180, 272);
    }
  }
  return canvas.toDataURL('image/png');
}
export const checks = {
  quick: 'fast',
  deep: 'deep',
  translation: 'translation',
  guide: 'deep',
  bilingual: 'bilingual',
  formula: 'formula',
  chart: 'chart',
};
export function checkLabels() {
  return {
    quick: trUI('Quick chat', '快速问答'),
    deep: trUI('In-depth chat', '深度问答'),
    translation: trUI('Live translation', '实时划译'),
    guide: trUI('Guide · JSON', '导读 · JSON'),
    bilingual: trUI('Bilingual · JSON', '双语 · JSON'),
    formula: trUI('Equation OCR', '公式识别'),
    chart: trUI('Chart reading', '图表读数'),
  };
}
export async function runProbe(id, settings, signal, language, complete, structured) {
  const role = checks[id];
  const opts = { settings, signal, role, mode: role };
  if (id === 'quick' || id === 'deep') {
    const quick = id === 'quick';
    const r = await complete(
      quick ? 'Connection test. 连接测试。' : 'Answer a short arithmetic question.',
      quick ? 'Reply with OK only.' : 'What is 19 plus 23? Return just the number.',
      { ...opts, emit: () => {} },
    );
    return (
      !r.partial && (quick ? /^OK[.。!！]?$/i.test(r.answer.trim()) : /^42[.。]?$/.test(r.answer.trim()))
    );
  }
  if (id === 'translation') {
    const zh = language === 'zh';
    const r = await complete(
      'Return the translation only. Keep all digits.',
      zh
        ? 'Translate to Simplified Chinese: There are 37 students.'
        : 'Translate to English: 班里有37名学生。',
      { ...opts, emit: () => {} },
    );
    return (
      !r.partial && /37/.test(r.answer) && (zh ? /学生|学员/.test(r.answer) : /students?/i.test(r.answer))
    );
  }
  if (id === 'guide') {
    const result = await structured(
      'Use page 1. Return {"sections":[{"heading":"Title","page":1,"quote":"exact sentence from page"}]}.',
      'Page 1: The sample contains 37 students.',
      opts,
    );
    const s = result?.sections?.[0];
    return (
      s?.page === 1 &&
      typeof s.heading === 'string' &&
      !!s.heading.trim() &&
      typeof s.quote === 'string' &&
      s.quote.includes('37 students')
    );
  }
  if (id === 'bilingual') {
    const zh = language === 'zh';
    const r = await structured(
      'Translate into ' +
        (zh ? 'Simplified Chinese' : 'English') +
        '. Keep digits and ids. Return {"translations":[{"id":1,"zh":"translation"}]}.',
      JSON.stringify([{ id: 1, text: zh ? 'There are 37 students.' : '有37名学生。' }]),
      opts,
    );
    const entry = r?.translations?.[0];
    return (
      entry?.id === 1 &&
      typeof entry.zh === 'string' &&
      /37/.test(entry.zh) &&
      (zh ? /学生|学员/.test(entry.zh) : /students?/i.test(entry.zh))
    );
  }
  const formula = id === 'formula';
  const result = await complete(
    formula
      ? 'Transcribe this equation as LaTeX. Return only the equation.'
      : 'Return only the letter under the tallest bar.',
    'Read this image.',
    { ...opts, images: [sampleImage(formula)], ...(formula ? {} : { emit: () => {} }) },
  );
  const value = result.answer
    .trim()
    .replace(/\\(?:boldsymbol|mathbf|mathrm|mathit|mathnormal)\b/g, '')
    .replace(/[\s`$\\{}\[\]()]/g, '');
  return !result.partial && (formula ? /^x(?:\^2|²)\+7=16[.。]?$/.test(value) : /^B[.。]?$/i.test(value));
}
