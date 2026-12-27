import type { CSSProperties } from 'react';

export function ProjectMark({
	className,
	style,
}: {
	className?: string;
	style?: CSSProperties;
}): JSX.Element {
	return <img src="/icon.png" alt="cldex" className={className} style={style} />;
}
