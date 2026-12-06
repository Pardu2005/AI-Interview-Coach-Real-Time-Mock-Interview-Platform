export async function extractTextFromPDF(file: File): Promise<string> {
  try {
    // Direct support for plain text or markdown resumes
    if (file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md')) {
      const plainText = await file.text();
      console.log('[File Parser] Extracted plain text resume length:', plainText.length);
      return plainText.trim();
    }

    const arrayBuffer = await file.arrayBuffer();
    const decoder = new TextDecoder('latin1');
    const rawText = decoder.decode(arrayBuffer);

    const textBlocks: string[] = [];
    
    // Match literal strings in PDF streams (e.g., (text) Tj or TJ blocks)
    const matches = rawText.match(/\(([^()]+)\)/g);
    if (matches && matches.length > 0) {
      for (const match of matches) {
        const str = match.slice(1, -1).trim();
        // Ignore short code fragments or pdf syntax keywords
        if (
          str.length > 1 && 
          /[a-zA-Z0-9]/.test(str) && 
          !str.startsWith('/') && 
          !str.includes('obj') && 
          !str.includes('stream')
        ) {
          const unescaped = str
            .replace(/\\([()\\])/g, '$1')
            .replace(/\\r/g, '\n')
            .replace(/\\n/g, '\n')
            .replace(/\\t/g, ' ');
          textBlocks.push(unescaped);
        }
      }
    }

    let extracted = textBlocks.join(' ').replace(/\s+/g, ' ').trim();

    // Fallback if literal string extraction yielded very short text
    if (extracted.length < 30) {
      const printableMatches = rawText.match(/[a-zA-Z0-9\s.,;:'"()\-–—@#&]{4,}/g);
      if (printableMatches) {
        const filtered = printableMatches
          .map(s => s.trim())
          .filter(s => 
            !s.startsWith('/') && 
            !s.startsWith('%') &&
            !s.includes('endobj') &&
            !s.includes('stream') &&
            !s.includes('xref') &&
            !s.includes('FontDescriptor') &&
            !s.includes('Encoding') &&
            !s.includes('MediaBox')
          );
        extracted = filtered.join(' ').replace(/\s+/g, ' ').trim();
      }
    }

    // Clean up non-printable or corrupted control characters
    extracted = extracted.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();

    console.log('[PDF Parser] Extracted raw resume text length:', extracted.length);
    console.log('[PDF Parser] Preview (first 500 chars):', extracted.slice(0, 500));

    if (!extracted || extracted.length < 10) {
      return `Resume file attached: ${file.name}.\nCandidate background details available in uploaded document.`;
    }

    return extracted;
  } catch (err) {
    console.error('Error reading raw PDF text:', err);
    return `Resume file attached: ${file.name}.\nCandidate background details available in uploaded document.`;
  }
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (error) => reject(error);
  });
}

