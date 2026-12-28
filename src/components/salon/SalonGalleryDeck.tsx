import { useRef, useState } from "react";

/** Real salon photos only, swiped natively. Renders nothing when the salon has none. */
export function SalonGalleryDeck({ images, salonName }: { images: string[]; salonName: string }) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const photos = images.filter((url) => !failedUrls[url]);
  if (photos.length === 0) return null;

  return (
    <div className="gallery" role="group" aria-label={`${salonName} photos`}>
      <div
        className="gallery-track"
        ref={track}
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget;
          if (clientWidth) setActiveIndex(Math.round(scrollLeft / clientWidth));
        }}
      >
        {photos.map((src, index) => (
          <img
            key={src}
            src={src}
            alt={photos.length > 1 ? `${salonName}, photo ${index + 1} of ${photos.length}` : salonName}
            loading={index === 0 ? "eager" : "lazy"}
            onError={() => setFailedUrls((prev) => ({ ...prev, [src]: true }))}
          />
        ))}
      </div>
      {photos.length > 1 ? (
        <div className="gallery-dots">
          {photos.map((src, index) => (
            <button
              key={src}
              type="button"
              aria-label={`Show photo ${index + 1}`}
              aria-current={index === activeIndex}
              onClick={() =>
                track.current?.scrollTo({ left: index * track.current.clientWidth, behavior: "smooth" })
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
