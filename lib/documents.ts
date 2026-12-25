export const formats = ".txt,.md,.docx,.pdf,.srt,.vtt";

// Убираем разметку и номера субтитров, сохраняя исходные метки времени.
export function subtitles(text: string) {
  return text
    .replace(/\r/g, "")
    .trim()
    .split(/\n\s*\n/)
    .flatMap((block) => {
      const lines = block.split("\n");
      const index = lines.findIndex((line) => line.includes("-->"));
      if (index < 0) return [];
      const time = lines[index].match(/(?:(?:\d{2}):)?\d{2}:\d{2}/)?.[0];
      const body = lines
        .slice(index + 1)
        .join(" ")
        .replace(/<v ([^>]+)>/g, "$1: ")
        .replace(/<[^>]+>/g, "")
        .trim();
      return body ? [(time ? "[" + time + "] " : "") + body] : [];
    })
    .join("\n");
}
async function pdfText(data: ArrayBuffer) {
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  const job = pdf.getDocument({ data, stopAtErrors: true });
  try {
    const doc = await job.promise;
    let text = "";
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      for (const item of content.items)
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
      text += "\n";
      page.cleanup();
    }
    return text;
  } finally {
    await job.destroy();
  }
}
export async function readDocument(file: File) {
  const ext = file.name.toLowerCase().match(/\.[^.]+$/)?.[0];
  if (!ext || !formats.split(",").includes(ext))
    throw Error("Подойдут файлы TXT, DOCX, PDF, MD, SRT или VTT.");
  let text = "";
  try {
    if (ext === ".pdf") text = await pdfText(await file.arrayBuffer());
    else if (ext === ".docx") {
      const mammoth = await import("mammoth");
      text = (
        await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
      ).value;
    } else {
      const data = await file.arrayBuffer();
      try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
      } catch {
        text = new TextDecoder("windows-1251").decode(data);
      }
      if (text.includes("\u0000")) throw Error();
      if (ext === ".vtt" || ext === ".srt") text = subtitles(text);
    }
  } catch {
    throw Error(
      "Не удалось прочитать файл. Проверьте формат и убедитесь, что документ не защищён паролем.",
    );
  }
  if (!text.trim())
    throw Error(
      ext === ".pdf"
        ? "В PDF нет доступного текста. Для скана нужно распознавание текста."
        : "В файле нет текста встречи.",
    );
  return text.trim();
}
