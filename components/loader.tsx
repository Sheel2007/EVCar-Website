/** Covers the page until the 3D scene has drawn. Plain HTML and CSS, so it is there from the first paint. */
export function Loader() {
  return (
    <div className="loader" role="status">
      <div className="loader-car" aria-hidden="true">
        <svg className="loader-frame" viewBox="0 0 240 110">
          <path d="M14 46 L98 50 L150 58 L226 62 Q234 63 232 70 L228 80 Q226 84 220 84 L70 88 Q60 88 54 80 L24 50" />
          <path d="M84 88 L84 22 Q84 10 96 10 L104 10 Q112 10 114 20 L122 54" />
          <path d="M142 86 L136 56 L154 24 Q157 18 162 24 L188 60" />
          <path d="M14 46 L84 70 M98 50 L84 88 M122 54 L142 86" />
        </svg>
        {['rear', 'front'].map((w) => (
          <svg key={w} className={`loader-wheel ${w}`} viewBox="0 0 48 48">
            <circle cx="24" cy="24" r="20" />
            <path d="M24 24V10M24 24L37.3 19.7M24 24L32.2 35.3M24 24L15.8 35.3M24 24L10.7 19.7" />
          </svg>
        ))}
      </div>
      <p>Loading the car</p>
    </div>
  )
}
