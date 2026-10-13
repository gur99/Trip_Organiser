/**
 * Tags available inside translated messages. `<bdi>` isolates user values (emails,
 * names) so they render correctly inside a sentence in the other direction.
 */
export const richTags = {
  bdi: (chunks: React.ReactNode) => <bdi>{chunks}</bdi>,
};
