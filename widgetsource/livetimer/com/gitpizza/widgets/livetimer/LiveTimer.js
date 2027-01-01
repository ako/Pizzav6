define(["exports", "react"], function (exports, react) { const { createElement, useEffect, useRef, useState } = react;
// A countdown restarts from the value the server sends; an interval skips a run while the previous one still executes.
function LiveTimer(props) {
    const seconds = props.seconds && props.seconds.status === "available" ? Number(props.seconds.value) : undefined;
    const tick = useRef(props.onTick);
    tick.current = props.onTick;
    const started = useRef(false);
    const [left, setLeft] = useState(seconds);
    const canStart = props.onStart && props.onStart.canExecute;
    useEffect(() => {
        if (canStart && !started.current) {
            started.current = true;
            props.onStart.execute();
        }
    }, [canStart]);
    useEffect(() => {
        if (seconds === undefined) return undefined;
        if (props.mode === "countdown") {
            const end = Date.now() + seconds * 1000;
            setLeft(seconds);
            if (seconds <= 0) return undefined;
            const id = setInterval(() => {
                const rest = Math.max(0, Math.ceil((end - Date.now()) / 1000));
                setLeft(rest);
                if (rest === 0) {
                    clearInterval(id);
                    if (tick.current && tick.current.canExecute) tick.current.execute();
                }
            }, 250);
            return () => clearInterval(id);
        }
        if (!(seconds > 0)) return undefined;
        const id = setInterval(() => {
            if (tick.current && tick.current.canExecute && !tick.current.isExecuting) tick.current.execute();
        }, seconds * 1000);
        return () => clearInterval(id);
    }, [seconds, props.mode]);
    if (props.mode !== "countdown" || left === undefined) return null;
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    return createElement("span", { className: props.class }, mm + ":" + ss);
}
exports.LiveTimer = LiveTimer; });
