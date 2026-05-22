export type HapaAsset = {
  id: string;
  type: 'image' | 'video' | 'json' | '3d';
  mimeType?: string;
  dataUrl?: string;
  url?: string;
  name?: string;
  path?: string;
};

export type HapaBundleStep = {
  id: string;
  name: string;
  model?: string;
  prompt?: string;
  status: 'success' | 'error';
  startedAt?: number;
  endedAt?: number;
  output?: any;
};

export type HapaBundle = {
  version: '1.0';
  kind: 'character' | 'ship' | 'media';
  createdAt: number;
  inputs: Record<string, any>;
  steps: HapaBundleStep[];
  assets: HapaAsset[];
  outputs: Record<string, any>;
};
