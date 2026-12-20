"use client";

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { Music2 } from 'lucide-react';

interface TrackCoverProps {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
}

/**
 * Resilient album artwork component: gracefully falls back to a calm gradient emblem
 * if a third-party CDN (e.g. Audius node) returns 503/404 or fails to load.
 */
export default function TrackCover({ src, alt, sizes, className = '' }: TrackCoverProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div className="absolute inset-0 bg-gradient-to-br from-[#1f332c] via-[#171b22] to-[#111318] flex items-center justify-center">
        <Music2 className="w-5 h-5 text-[#52b788]/70" />
      </div>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      unoptimized
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
