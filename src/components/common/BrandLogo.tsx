export default function BrandLogo({ height = 36 }: { height?: number }) {
	return (
		<>
			<img
				src="/workstream-horizontal.png"
				alt="WorkStream"
				className="brand-logo-light"
				style={{
					height: `${height}px`,
					width: "auto",
					maxWidth: "100%",
					objectFit: "contain",
				}}
			/>
			<img
				src="/workstream-horizontal-dark.png?v=3"
				alt="WorkStream"
				className="brand-logo-dark"
				style={{
					height: `${height}px`,
					width: "auto",
					maxWidth: "100%",
					objectFit: "contain",
				}}
			/>
		</>
	);
}
