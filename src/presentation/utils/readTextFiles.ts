export interface TextFilePayload {
  readonly filename: string;
  readonly content: string;
}

export async function readFilesAsText(files: FileList | readonly File[]): Promise<readonly TextFilePayload[]> {
  const list = Array.from(files);
  return Promise.all(
    list.map(async (file) => ({
      filename: file.name,
      content: await file.text(),
    })),
  );
}
