export async function example() {
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const doc = await PDFDocument.create();
  doc.setCreationDate(new Date(0));
  doc.setModificationDate(new Date(0));
  const title = await doc.embedFont(StandardFonts.TimesRomanBold);
  const body = await doc.embedFont(StandardFonts.TimesRoman);
  const label = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(23 / 255, 23 / 255, 26 / 255),
    accent = rgb(156 / 255, 29 / 255, 47 / 255);
  for (let i = 0; i < 2; i++) {
    const page = doc.addPage([540, 690]);
    const text = (s, y, size = 13, font = body, color = ink, x = 49) =>
      page.drawText(s, { x, y, size, font, color, maxWidth: 441, lineHeight: size * 1.6 });
    text(
      'TOPSIGHT   /   READING SAMPLE                                         0' + (i + 1) + '   /   02',
      640,
      10,
      label,
      accent,
    );
    page.drawLine({ start: { x: 49, y: 623 }, end: { x: 490, y: 623 }, thickness: 1, color: accent });
    text(i ? 'What the chart leaves out' : 'Reading beyond the mean', 565, 32, title);
    text('A short exercise with simulated data', 533, 15, body, accent);
    if (!i) {
      text(
        'Two groups of students read the same article. One group received a glossary. The other group received a short summary. Both groups obtained an average score of six points on a ten-point quiz.',
        480,
      );
      text('Figure 1.    Individual quiz scores, ordered within each group', 375, 13, title);
      for (const [row, values] of [
        [0, [5, 5, 6, 7, 7]],
        [1, [2, 4, 6, 8, 10]],
      ]) {
        text(row ? 'Summary' : 'Glossary', 317 - row * 45, 11, label, accent);
        values.forEach((v, k) => {
          page.drawRectangle({
            x: 133 + 66 * k,
            y: 310 - row * 45,
            width: 55,
            height: 27,
            color: rgb(1 - 0.009 * v, 1 - 0.032 * v, 1 - 0.026 * v),
          });
          text(String(v), 318 - row * 45, 11, label, ink, 156 + 66 * k);
        });
      }
      text(
        'The means coincide, but the scores in the second group span a wider range. Which observations would you want to inspect before deciding how to teach the next class?',
        208,
      );
    } else {
      text('1.  Check the comparison', 482, 17, title, accent);
      text(
        'The table contains only five students per group. It does not tell us how students were assigned, what they knew before reading, or whether the same questions were difficult for everyone.',
        448,
      );
      text('2.  Return to the evidence', 323, 17, title, accent);
      text(
        'Compare the lowest score in each row on the previous page. The difference is descriptive. A causal interpretation would require evidence about assignment and the testing procedure.',
        290,
      );
      text(
        'Write one sentence that the table supports and one question that it cannot answer. Attach your note to the passage above.',
        166,
      );
    }
    text('ILLUSTRATIVE DATA ONLY     /     NOT AN EMPIRICAL STUDY', 48, 9, label, accent);
  }
  return new File([await doc.save()], 'Reading beyond the mean.pdf', { type: 'application/pdf' });
}

// Prepared examples only. The reader uses these on the bundled two-page paper without an API.
export function exampleGuide() {
  const sections = [
    [
      trUI('Question', '研究问题'),
      trUI(
        'Does the same average mean that both groups learned equally well?',
        '两组均分相同，能说明学习效果一样吗？',
      ),
      1,
      'Both groups obtained an average score of six points',
    ],
    [
      trUI('Comparison', '比较方法'),
      trUI(
        'Two groups read one article. One used a glossary and one used a summary. Each group had just five students.',
        '两组学生阅读同一篇文章，一组拿到词汇表，另一组拿到摘要。每组只有五人。',
      ),
      2,
      'The table contains only five students per group',
    ],
    [
      trUI('Finding', '主要发现'),
      trUI(
        'Both means are 6 out of 10. Scores range from 5 to 7 with the glossary and 2 to 10 with the summary.',
        '两组均为 6 分，满分 10 分。词汇表组在 5 至 7 分之间，摘要组在 2 至 10 分之间。',
      ),
      1,
      'The means coincide, but the scores in the second group span a wider range.',
    ],
    [
      trUI('Limits', '结论边界'),
      trUI(
        'The paper does not explain how students were assigned. This comparison alone cannot show a causal effect.',
        '文中没有说明分组方式。仅凭这组比较，不能认定词汇表改善了成绩。',
      ),
      2,
      'The difference is descriptive.',
    ],
  ];
  return {
    sample: true,
    opening: trUI(
      'Read the two rows in Figure 1 before interpreting the mean.',
      '先对照图 1 的两行分数，再判断均值能说明什么。',
    ),
    readable_pages: 2,
    page_count: 2,
    sections: sections.map(([heading, body], i) => ({ heading, body, evidence_ids: ['sample-' + i] })),
    evidence: sections.map(([, , page, quote], i) => ({ id: 'sample-' + i, page, quote })),
    closing: trUI(
      'What would you ask about the students before comparing results?',
      '比较两组前，你还想了解学生的哪些情况？',
    ),
  };
}
export function exampleBlocks(no, rows) {
  const copy =
    no === 1
      ? [
          ['Reading beyond the mean', '平均分之外'],
          ['A short exercise with simulated data', '用模拟数据练习读图'],
          [
            'Two groups of students read the same article. One group received a glossary. The other group received a short summary. Both groups obtained an average score of six points on a ten-point quiz.',
            '两组学生阅读同一篇文章。一组拿到词汇表，另一组拿到一份简短摘要。在满分为十分的测验中，两组的平均分都是六分。',
          ],
          [
            'Figure 1. Individual quiz scores, ordered within each group',
            '图 1　各组学生的测验成绩，按分数从低到高排列',
          ],
          ['Glossary     5   5   6   7   7', '词汇表组　5、5、6、7、7'],
          ['Summary     2   4   6   8   10', '摘要组　2、4、6、8、10'],
          [
            'The means coincide, but the scores in the second group span a wider range. Which observations would you want to inspect before deciding how to teach the next class?',
            '均值相同，但第二组的分数更分散。决定下一节课怎么教之前，你会先看哪些观测值？',
          ],
        ]
      : [
          ['What the chart leaves out', '图表没有告诉我们的事'],
          ['1. Check the comparison', '1. 核对比较条件'],
          [
            'The table contains only five students per group. It does not tell us how students were assigned, what they knew before reading, or whether the same questions were difficult for everyone.',
            '表中每组只有五名学生。我们不知道学生是怎么分组的、阅读前掌握了哪些知识，也不知道大家是否都被同样的题目难住。',
          ],
          ['2. Return to the evidence', '2. 回到证据'],
          [
            'Compare the lowest score in each row on the previous page. The difference is descriptive. A causal interpretation would require evidence about assignment and the testing procedure.',
            '比较上一页两行的最低分。这个差异只能描述现象。要作因果解释，还需要了解分组和测验过程。',
          ],
          [
            'Write one sentence that the table supports and one question that it cannot answer. Attach your note to the passage above.',
            '写下一条数据支持的结论和一个数据无法回答的问题，附在上面的段落旁。',
          ],
        ];
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const used = new Set();
  const blocks = copy.map(([source, zh], i) => {
    const ids = rows
      .filter(
        (r) =>
          !used.has(r.id) &&
          norm(r.text).length > 0 &&
          norm(source).includes(norm(r.text)) &&
          (norm(r.text).length > 3 || i === 4 || i === 5),
      )
      .map((r) => {
        used.add(r.id);
        return r.id;
      });
    return { kind: i === 0 ? 'heading' : 'paragraph', source, zh, ids };
  });
  if (no === 1) {
    // Preserve both score rows, including their labels, as one source region.
    const cells = rows.filter((r) => r.box[1] > 0.49 && r.box[1] < 0.65);
    blocks.splice(4, 2, {
      kind: 'table',
      ids: cells.map((r) => r.id),
      box: [0.074, 0.485, 0.816, 0.157],
      source: 'Glossary 5 5 6 7 7 / Summary 2 4 6 8 10',
    });
  }
  return { blocks };
}
