import { useState, type ReactNode } from 'react';

/** 서명이 없거나 이미지 로드에 실패하면 같은 자리에 이모지를 띄운다. */
export function GameAvatar({ url, fallback, className, lazy }: {
  url?: string;
  fallback: ReactNode;
  className?: string;
  lazy?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string>();
  if (!url || failedUrl === url) return <span className={className} aria-hidden>{fallback}</span>;
  return <img className={className} src={url} alt="" decoding="async" loading={lazy ? 'lazy' : 'eager'} onError={() => setFailedUrl(url)} />;
}
