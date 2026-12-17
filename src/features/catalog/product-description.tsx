/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type { JSONContent } from "@tiptap/core";
import type { ReactNode } from "react";

export function ProductDescription({
  document,
  name,
}: {
  document: JSONContent;
  name: string;
}) {
  function render(node: JSONContent, index: number): ReactNode {
    const children = node.content?.map(render);
    switch (node.type) {
      case "text": {
        let text: ReactNode = node.text;
        for (const mark of node.marks ?? []) {
          if (mark.type === "bold") text = <strong>{text}</strong>;
          if (mark.type === "italic") text = <em>{text}</em>;
          if (mark.type === "underline") text = <u>{text}</u>;
        }
        return <span key={index}>{text}</span>;
      }
      case "hardBreak":
        return <br key={index} />;
      case "paragraph":
        return <p key={index}>{children?.length ? children : <br />}</p>;
      case "heading":
        return <h3 key={index}>{children}</h3>;
      case "bulletList":
        return <ul key={index}>{children}</ul>;
      case "orderedList":
        return <ol key={index}>{children}</ol>;
      case "listItem":
        return <li key={index}>{children}</li>;
      case "image":
      case "video": {
        const src = node.attrs?.src;
        if (typeof src !== "string" || !/^(https?:\/\/|\/[^/])/i.test(src))
          return null;
        if (node.type === "video")
          return (
            <video
              key={index}
              src={src}
              aria-label={name}
              controls
              playsInline
              preload="metadata"
            />
          );
        // eslint-disable-next-line @next/next/no-img-element
        return <img key={index} src={src} loading="lazy" alt={name} />;
      }
      default:
        return null;
    }
  }
  return (
    <div className="product-rich-content">{document.content?.map(render)}</div>
  );
}
