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
