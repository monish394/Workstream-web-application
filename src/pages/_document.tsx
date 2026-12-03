import Document, {
	type DocumentContext,
	Head,
	Html,
	Main,
	NextScript,
} from "next/document";

interface DocumentProps {
	runtimeConfig: {
		apiUrl: string;
	};
}

export default class MyDocument extends Document<DocumentProps> {
	static async getInitialProps(ctx: DocumentContext) {
		const initialProps = await Document.getInitialProps(ctx);
		const apiUrl =
			process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
			"http://localhost:4000/task_management/api/v1";
		return {
			...initialProps,
			runtimeConfig: { apiUrl },
		};
	}

	render() {
		const configJson = JSON.stringify(
			this.props.runtimeConfig || {
				apiUrl:
					process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
					"http://localhost:4000/task_management/api/v1",
			},
		);

		return (
			<Html lang="en">
				<Head>
					<link rel="icon" type="image/png" href="/workstream-icon.png" />
					<link rel="shortcut icon" href="/workstream-icon.png" />
					<link rel="apple-touch-icon" href="/workstream-icon.png" />
					<script
						id="runtime-config"
						// biome-ignore lint/security/noDangerouslySetInnerHtml: injecting safe runtime config JSON
						dangerouslySetInnerHTML={{
							__html: `window.__RUNTIME_CONFIG__ = ${configJson};`,
						}}
					/>
					<script
						id="theme-init"
						// biome-ignore lint/security/noDangerouslySetInnerHtml: preventing theme flash before hydration
						dangerouslySetInnerHTML={{
							__html: `(function(){try{var t=localStorage.getItem("workstream-theme");if(t!=="dark"&&t!=="light"){t="light";}document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","light");}})();`,
						}}
					/>
				</Head>
				<body className="antialiased">
					<Main />
					<NextScript />
				</body>
			</Html>
		);
	}
}
