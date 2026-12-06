// 하나 둘 (hanadul) brand mark and lockup, using the hanadul shield/flex app icon.

/** The hanadul icon mark alone, `height` px square. */
export function BrandMark({ height = 24, className, style }) {
  return (
    <img
      src="icon-180.png"
      alt="하나 둘"
      width={height}
      height={height}
      className={className}
      draggable={false}
      style={{
        flex: 'none',
        borderRadius: '22%',
        objectFit: 'cover',
        display: 'inline-block',
        ...style,
      }}
    />
  )
}

/**
 * The 하나 둘 · hanadul lockup at `size` px type: square logo mark followed by "하나 둘"
 * and "hanadul" in the logo's warm orange.
 */
export default function BrandLogo({ size = 34, as: Tag = 'span', className = '', style }) {
  return (
    <Tag className={('brand-lockup ' + className).trim()} dir="ltr" style={{ fontSize: size, ...style }}>
      <img
        src="icon-180.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="brand-lockup-mark"
      />
      <span className="brand-lockup-open">하나 둘</span>{' '}
      <span className="brand-lockup-gym">hanadul</span>
    </Tag>
  )
}
