const files = import.meta.glob<string>('../../assets/events/ep01-v2-audio/*', {
  eager: true, query: '?url', import: 'default',
});

export function audioUrl(file: string): string {
  return files['../../assets/events/ep01-v2-audio/' + file];
}

export function sceneEffects(rows: readonly { effect?: string; ambience?: string }[]) {
  const sounds: Record<string, string> = {};
  for (const row of rows) {
    for (const file of [row.effect, row.ambience]) {
      if (file) sounds[file.replace(/\.wav$/, '')] = audioUrl(file);
    }
  }
  return sounds;
}
