export function PublicLinks() {
  return (
    <nav className="public-links" aria-label="Help and policies">
      {['Privacy', 'Support', 'Terms'].map((label) => (
        <a
          key={label}
          href={'https://movetogether.axeyx.com/' + label.toLowerCase()}
          target="_blank"
          rel="noopener noreferrer"
        >
          {label === 'Privacy' ? 'Privacy policy' : label}
        </a>
      ))}
    </nav>
  )
}
