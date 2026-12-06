import os
import subprocess

# Fallback launcher: lets a service still set to "python server.py" run the Node app.
subprocess.run(["npm", "install", "--omit=dev"], check=True)
os.execvp("node", ["node", "server.js"])
