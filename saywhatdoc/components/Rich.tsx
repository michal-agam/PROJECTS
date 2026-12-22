const LTR =
  /(https?:\/\/[^\s,]+[^\s,.;:)]|www\.[^\s,]+[^\s,.;:)]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?:[a-z0-9-]+\.)+(?:gov|co|org|muni|ac|net)(?:\.il)\b(?:\/[^\s,]*[^\s,.;:)])?|\+972[\d-]{8,12}|\*\d{3,5}\b|\b0\d{1,2}-?\d{3}-?\d{4}\b|\b1-?[78]00-?\d{2,3}-?\d{2,4}(?:-\d{2,3})?\b)/gi;

/** טקסט בלבד. כתובות ומספרי טלפון נעטפים כדי שלא יתהפכו בעברית. */
export function Rich({ text }: { text: string }) {
  return text.split(LTR).map((part, i) =>
    i % 2 ? (
      <bdi dir="ltr" key={i}>
        {part}
      </bdi>
    ) : (
      part
    )
  );
}
