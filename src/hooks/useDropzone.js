'use client';

import { useState, useCallback, useRef } from 'react';

export function useDropzone({ onDrop, accept } = {}) {
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef(null);

  const handleDragOver = useCallback((e) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && onDrop) onDrop(file);
  }, [onDrop]);

  const open = useCallback(() => {
    inputRef.current?.click();
  }, []);

  return {
    isDragging,
    inputRef,
    getRootProps: () => ({
      onDragOver: handleDragOver,
      onDragLeave: handleDragLeave,
      onDrop: handleDrop,
      onClick: open,
    }),
    getInputProps: () => ({
      ref: inputRef,
      type: 'file',
      accept,
      className: 'hidden',
      onChange: (e) => {
        const file = e.target.files[0];
        if (file && onDrop) onDrop(file);
        e.target.value = '';
      },
    }),
  };
}
