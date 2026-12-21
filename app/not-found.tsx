/** An address that leads nowhere, on any of our hostnames. "/" is the dashboard on the back office and the home page on the website. */
export default function NotFound() {
  return (
    <section className="access-screen">
      <div>
        <h1>This page is not here</h1>
        <p>The address may have changed, or the page may have been removed. Nothing you saved is affected.</p>
        <a href="/">Back to the start</a>
      </div>
    </section>
  );
}
