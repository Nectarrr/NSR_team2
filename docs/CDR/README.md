# Northern Sea Route Ambulance System CDR

## Run the presentation and validation exercise

With Python 3.9 or later, run `python3 start.py` from the repository root. On Windows, use `py -3 start.py`. Open the **Presentation** address printed in the terminal. The launcher serves the deck and validation workspace on the viewer’s computer. It picks a free port automatically when port 8765 or 4182 is occupied. Keep the terminal open during the session and press **Ctrl+C** to stop both servers.

The **Prototype Test** slide opens the validation workspace. Keep the exercise tab open during a run so it can process simulated messages on schedule. Exercise results are saved on the viewer’s computer in `MRCC-Validation/data/runs/`. See the [validation workspace instructions](../../MRCC-Validation/README.md) for the exercise and exports.

## Serve the deck separately

The `docs/CDR` directory can also be served under any URL prefix by a static HTTP server. The entry point is `index.html`. In that setup, the **Prototype Test** slide shows the local setup instructions. Run `python3 start.py` from the repository root and open the **Validation** address it prints.
