# ELI16: throwaway agents start with the public tunnel off

When setup makes a new agent it writes a settings file, and that file switched the "tunnel" on by default. The tunnel gives the agent a public web address. That is fine for a real agent, but a throwaway agent, made only to test something, should not open a public address on its first start.

Setup already knows when an agent is a throwaway: it lives in a temporary folder, it was given an expiry time, or it lives under the test-deploys folder, or it is a home made by the test-as-self recipe. A throwaway placed somewhere else by hand and set up with plain init is not recognized (test-as-self covers its own targets). This change uses that same knowledge. For those agents, setup now records the tunnel as off. Everyone else is unchanged. A person who really wants a tunnel on a throwaway agent can switch it on in the agent's settings afterwards, and on an ordinary project the keep option still gives the normal default. For a recognized throwaway home, keep only decides how long it lasts, so its tunnel stays off. The test-as-self tool also switches the tunnel off for any target it is given, and checks that before starting the server.

How it was checked: unit tests cover an ordinary agent (unchanged), a temp-folder agent, an expiry agent and a test-deploys agent (all off), an ordinary project with the keep option (default kept), and a kept throwaway home (off). A test also runs a real setup in a temporary folder and reads the settings it wrote. They are run before the change is committed.

The risk is small. Only newly created disposable agents change, and only the tunnel's starting value. Undoing the change restores the old behaviour.
