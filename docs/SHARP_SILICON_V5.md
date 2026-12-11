# V5 - sharp silicon

V4's simplified geometry, single scheduled rendering loop, cached scroll layout and efficient shader are retained. During scroll the renderer now uses a higher pixel budget, a bounded resolution range, and fewer resolution changes. After 180 ms without meaningful scroll progress it redraws the scene at higher resolution (up to 3.2 megapixels on WebGL and a device pixel ratio cap of 2). Stationary traffic updates use a lower cadence rather than degrading the resolution. The city map uses the sharp resolution policy. Device-dependent resolution caps still apply. No photo substitution, geometry changes or production promotion. 

Validated JS syntax and resolution-policy inequalities for ten device combinations. Browser visual and actual GPU performance tests remain necessary.
