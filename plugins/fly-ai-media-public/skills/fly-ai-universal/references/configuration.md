> Direct mode setup only. Skip when the App handles the request.

# Configuration

## Required credential

On a new computer, run the first-use setup:

```text
node scripts/fly-ai.mjs onboard
```

The command requests only the FLY API Key with hidden input and saves the
protected credential. It never accepts the key as a command argument, so the
key does not enter shell history.

Run `system config-check` afterward. Do not place the key in prompts, request
JSON, command arguments, source control, or chat messages.

For managed environments, `FLY_API_KEY` may instead be supplied as an
environment variable. Environment variables take precedence over the local
credential file.

The generated credential file uses this internal shape:

```json
{
  "flyApiKey": "<your key>"
}
```

On POSIX systems the command restricts the file to the current user.

## System data and media directories

Small credentials, configuration, tasks, batches, and logs use the native
per-user system data directory:

```text
Windows: %LOCALAPPDATA%\FLY AI Universal
macOS:   ~/Library/Application Support/FLY AI Universal
Linux:   $XDG_DATA_HOME/fly-ai-universal
         or ~/.local/share/fly-ai-universal
```

Set `FLY_AI_DATA_DIR` to override the root for a portable workspace, server, container, or test.

Generated images, video, audio, prepared references, and media cache use only
the directory selected when the user first asks to generate media. They do not
fall back to the system data directory. Run `media-dir configure` to choose or
change that directory.

Run `system config-check` to verify `flyApiKeyConfigured`,
`mediaRootConfigured`, `mediaRootWritable`, `credentialReady`, and
`generationReady` without exposing the key. Capability discovery requires only
credential readiness. If the media directory is unavailable, generation stops
before submission.

FLY API connection routing is part of the installed skill. Do not ask users to
inspect, enter, or change connection addresses.
