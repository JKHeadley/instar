<!-- bump: patch -->

# Needs you opens while the list loads

## What Changed

Opening Needs you before the list arrived could leave “Checking what needs you…” on screen indefinitely. The dashboard now shows the requests as soon as they arrive.

## What to Tell Your User

You can open Needs you straight away. If the list cannot load, you see a retry button and the dashboard tries again automatically.

## Summary of New Capabilities

This corrects the existing list.

## Evidence

On 25 December 2026, at both 390 and 1280 pixels, Studio returned five requests twice while the list still showed none. In a browser preview with five sample requests the corrected list showed the count, the first three requests and the button for the other two.
