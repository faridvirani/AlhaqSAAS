"use client";

import { useEffect, useRef, useState, type ComponentProps } from "react";
import { getPrivateStorageObjectUrl, getPrivateStoragePath } from "@/lib/secure-storage";

type SecureImageProps = Omit<ComponentProps<"img">, "src"> & { src?: string | null; onAccessError?: () => void };

export function SecureImage({ src, onError, onAccessError, loading = "eager", ...props }: SecureImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState("");
  const imageRef = useRef<HTMLImageElement>(null);
  const onAccessErrorRef = useRef(onAccessError);
  const privatePath = getPrivateStoragePath(src);

  useEffect(() => { onAccessErrorRef.current = onAccessError; }, [onAccessError]);

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    if (!src) {
      setResolvedSrc("");
      return;
    }
    setResolvedSrc("");
    let observer: IntersectionObserver | undefined;
    const load = () => {
      void getPrivateStorageObjectUrl(src).then((value) => {
        if (!active) {
          if (getPrivateStoragePath(src) && value.startsWith("blob:")) URL.revokeObjectURL(value);
          return;
        }
        objectUrl = getPrivateStoragePath(src) ? value : "";
        setResolvedSrc(value);
      }).catch(() => {
        if (active) onAccessErrorRef.current?.();
      });
    };
    if (loading === "lazy" && typeof IntersectionObserver !== "undefined" && imageRef.current) {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer?.disconnect();
          load();
        }
      }, { rootMargin: "160px" });
      observer.observe(imageRef.current);
    } else {
      load();
    }
    return () => {
      active = false;
      observer?.disconnect();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [loading, privatePath, src]);

  return <img {...props} ref={imageRef} src={resolvedSrc || undefined} loading={loading} onError={onError} />;
}
