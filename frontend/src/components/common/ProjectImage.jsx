import { useState } from 'react';

/**
 * Proje görseli; yüklenemezse marka renklerinde gradyan yedek gösterir.
 */
export default function ProjectImage({ project, className = '', ...rest }) {
  const [failed, setFailed] = useState(false);
  const [from, to] = project.accent || ['#1a2a44', '#9b1c31'];

  if (failed || !project.image) {
    return (
      <div
        className={`project-image project-image--fallback ${className}`}
        style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
        role="img"
        aria-label={project.title}
      >
        <span>{project.type}</span>
      </div>
    );
  }

  // Görsel hiçbir zaman kesilmez: önde tam görünür (contain), arkada aynı görselin bulanık hâli dolgu olur.
  return (
    <div className={`project-image-wrap ${className}`} {...rest}>
      <img className="project-image__bg" src={project.image} alt="" aria-hidden="true" loading="lazy" />
      <img
        className="project-image"
        src={project.image}
        alt={project.title}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
