import React from "react";

/**
 * One part of a page that can fail alone (the owner, 3.12: "an error boundary per section"). A part whose data
 * arrives in a shape it cannot draw is replaced by one quiet line, and the rest of the page keeps working. No
 * error text, stack or code reaches the screen. The part tries again when its `reset` value changes (a new
 * reading of the board) or when the visitor presses the line's button.
 */
export class SectionBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false, reset: props.reset };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(props, state) {
    return props.reset !== state.reset ? { failed: false, reset: props.reset } : null;
  }

  componentDidCatch(error) {
    if (import.meta.env?.DEV) console.error(`section ${this.props.name || ""}:`, error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const en = typeof document !== "undefined" && document.documentElement.lang === "en";
    return (
      <div className="lx-wrap mt-4" role="status" data-section-fallback={this.props.name || ""}>
        <p className="rounded-2xl p-3 text-[14px]" style={{ border: "1px dashed var(--lx-line, #d0d5dd)", color: "var(--lx-muted, #667085)" }}>
          {en ? "This part is being measured again. The rest of the page is live." : "החלק הזה נמדד מחדש. שאר העמוד פעיל."}{" "}
          <button type="button" className="underline" onClick={() => this.setState({ failed: false })}>{en ? "Show it again" : "להצגה מחדש"}</button>
        </p>
      </div>
    );
  }
}

export default SectionBoundary;
