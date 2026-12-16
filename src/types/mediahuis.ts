export type MediahuisTextAnnotation = {
  index: number;
  length: number;
  name: string;
  value?: string;
};

export type MediahuisField = {
  name: string;
  value?: string;
  annotations?: MediahuisTextAnnotation[];
};

export type MediahuisPicture = {
  src: string;
  width?: number;
  height?: number;
};

export type MediahuisElement = {
  id: string;
  type: string;
  fields: MediahuisField[];
  children?: string[];
  picture?: MediahuisPicture;
};

/** Full story body as served by `/_next/data`, trimmed by the proxy's `/next-data`. */
export type MediahuisStory = {
  title: string;
  published?: string;
  authors: string[];
  elements: MediahuisElement[];
};
