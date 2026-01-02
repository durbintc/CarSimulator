"use strict";

// ============================================================================
// WebGL Context and Program References
// ============================================================================
let gl:WebGLRenderingContext;      // WebGL rendering context
let canvas:HTMLCanvasElement;      // HTML canvas element
let program:WebGLProgram;          // Compiled shader program
let bufferId:WebGLBuffer;          // GPU buffer for vertex data

// ============================================================================
// Shader Uniform and Attribute Locations
// ============================================================================
let umv:WebGLUniformLocation;      // Model-view matrix uniform
let uproj:WebGLUniformLocation;    // Projection matrix uniform

// Vertex attribute locations
let vPosition:GLint;               // Vertex position attribute
let vColor:GLint;                  // Vertex color attribute
let vNormal:GLint;                 // Vertex normal attribute
let vAmbientDiffuseColor:GLint;    // Material ambient/diffuse color
let vSpecularColor:GLint;          // Material specular highlight color
let vSpecularExponent:GLint;       // Material shininess

// Lighting uniform locations
let light_position:WebGLUniformLocation;   // Main light position
let light_color:WebGLUniformLocation;      // Main light color
let ambient_light:WebGLUniformLocation;    // Ambient light intensity

// Spotlight uniform locations (for headlights and emergency lights)
let beam_position: WebGLUniformLocation;
let beam_direction: WebGLUniformLocation;
let beam_color: WebGLUniformLocation;
let beam_cutoff: WebGLUniformLocation;     // Spotlight cone angle
let beam_exponent: WebGLUniformLocation;   // Spotlight falloff

// ============================================================================
// Car State Variables
// ============================================================================
let xoffset:number;                // Car's X position
let yoffset:number;                // Car's Y position
let zoffset:number;                // Car's Z position
let theta:number;                  // Car's rotation angle

// Movement state
let forward:boolean = true;        // Moving forward vs backward
let go:boolean = false;            // Whether car is moving
let wheelRotate:number = 0;        // Wheel rotation angle

// Steering state
let right:boolean = false;         // Turning right
let left:boolean = false;          // Turning left

// ============================================================================
// Camera and View Variables
// ============================================================================
let camera:number = 1;             // Camera mode (1=free, 2=POV, 3=chase)
let zoom:number = 45;              // Field of view angle
let dolly:number = 20;             // Camera distance (for mode 1)
let carCam:boolean = false;        // Lock camera to car in mode 1
let headspin = 0;                  // Head rotation angle for POV camera

// ============================================================================
// Lighting State
// ============================================================================
let stationary = false;            // Toggle overhead stationary light
let headlight = false;             // Toggle car headlights
let emergency = false;             // Toggle emergency lights

// Emergency light rotation angles
let emergencyR_theta = 0;          // Red emergency light angle
let emergencyB_theta = toradians(180);  // Blue emergency light angle

// ============================================================================
// Geometry Variables
// ============================================================================
let x:number;                      // Cube half-width
let y:number;                      // Cube half-height
let z:number;                      // Cube half-depth
let wp = 1010;                     // Wheel points (vertex count)

// Import helper functions from helper module
import {
    initShaders,
    vec4,
    mat4,
    vec3,
    flatten,
    perspective,
    translate,
    lookAt,
    rotateX,
    rotateY,
    scalem,
    rotateZ,
    toradians
} from './helperfunctions.js';

// ============================================================================
// Initialization - Called when page loads
// ============================================================================
window.onload = function init() {
    // Get canvas element from HTML
    canvas = document.getElementById("gl-canvas") as HTMLCanvasElement;

    // Get WebGL 2 context with antialiasing enabled
    gl = canvas.getContext('webgl2', {antialias:true}) as WebGLRenderingContext;
    if (!gl) {
        alert("WebGL isn't available");
    }

    // Compile and link vertex and fragment shaders
    program = initShaders(gl, "vertex-shader", "fragment-shader");
    gl.useProgram(program);

    // Get uniform and attribute locations from shader program
    umv = gl.getUniformLocation(program, "model_view");
    uproj = gl.getUniformLocation(program, "projection");
    vPosition = gl.getAttribLocation(program, "vPosition");
    vColor = gl.getAttribLocation(program, "vColor");
    vNormal = gl.getAttribLocation(program, "vNormal");
    vAmbientDiffuseColor = gl.getAttribLocation(program, "vAmbientDiffuseColor");
    vSpecularColor = gl.getAttribLocation(program, "vSpecularColor");
    vSpecularExponent = gl.getAttribLocation(program, "vSpecularExponent");
    light_position = gl.getUniformLocation(program, "light_position");
    light_color = gl.getUniformLocation(program, "light_color");
    ambient_light = gl.getUniformLocation(program, "ambient_light");
    beam_position = gl.getUniformLocation(program, "beam_position");
    beam_direction = gl.getUniformLocation(program, "beam_direction");
    beam_color = gl.getUniformLocation(program, "beam_color");
    beam_cutoff = gl.getUniformLocation(program, "beam_cutoff");
    beam_exponent = gl.getUniformLocation(program, "beam_exponent");

    // Initialize car position to origin
    xoffset = yoffset = zoffset = 0;
    theta = 90; // Start facing right

    // ========================================================================
    // Keyboard Event Handlers
    // ========================================================================
    window.addEventListener("keydown", function(event) {
        let min = 5;              // Minimum zoom/dolly distance
        let dollyMax = 40;        // Maximum dolly distance
        let zoomMax = 120;        // Maximum zoom (field of view)

        switch(event.key) {
            // Movement controls
            case " ":               // Space - stop
                go = false;
                break;
            case "ArrowDown":       // Move backward
                go = true;
                forward = false;
                break;
            case "ArrowUp":         // Move forward
                go = true;
                forward = true;
                break;

            // Steering controls
            case "ArrowLeft":       // Turn left
                left = true;
                break;
            case "ArrowRight":      // Turn right
                right = true;
                break;

            // Zoom controls (field of view)
            case "q":               // Zoom in (decrease FOV)
                if (zoom > min){zoom--;}
                break;
            case "w":               // Zoom out (increase FOV)
                if (zoom < zoomMax){zoom++;}
                break;

            // Dolly controls (camera distance)
            case "a":               // Move camera closer
                if (dolly < dollyMax) {dolly++;}
                break;
            case "s":               // Move camera farther
                if (dolly > min) {dolly--;}
                break;

            // Camera mode controls
            case "f":               // Toggle car-following in mode 1
                carCam = !carCam;
                break;
            case "r":               // Reset camera settings
                dolly = 20;
                zoom = 45;
                break;
            case "1":               // Free roam camera
                camera = 1;
                break;
            case "2":               // First-person POV camera
                camera = 2;
                break;
            case "3":               // Chase camera
                camera = 3;
                break;

            // Lighting controls
            case "0":               // Toggle overhead light
                stationary = !stationary;
                break;
            case "9":               // Toggle headlights
                headlight = !headlight;
                break;
            case "8":               // Toggle emergency lights
                emergency = !emergency;
                break;

            // Head rotation (for POV mode)
            case "z":               // Turn head left
                headspin += 1;
                break;
            case "x":               // Turn head right
                headspin -= 1;
                break;
        }
    });

    // Handle key release events (for continuous steering)
    window.addEventListener("keyup", function(event) {
        switch(event.key) {
            case "ArrowLeft":       // Stop turning left
                left = false;
                break;
            case "ArrowRight":      // Stop turning right
                right = false;
                break;
        }
        requestAnimationFrame(render);
    });

    // Create geometry and upload to GPU
    makeCubeAndBuffer();

    // Set viewport to match canvas size
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

    // Set clear color to white
    gl.clearColor(1.0, 1.0, 1.0, 1.0);

    // Enable depth testing for proper 3D rendering
    gl.enable(gl.DEPTH_TEST);

    // Start animation loop (target 60 FPS)
    window.setInterval(update, 16);
};

// ============================================================================
// Geometry Creation Functions
// ============================================================================

/**
 * Creates a cube with specified dimensions
 * @param x Half-width
 * @param y Half-height
 * @param z Half-depth
 * @returns Array of vertices with positions and normals interleaved
 */
function makeCube(x:number, y:number, z:number){
    let cubepoints:vec4[] = [];

    // Front face (z+)
    let normalFront = new vec4(0.0, 0.0, 1.0, 0.0);
    cubepoints.push(new vec4(x, -y, z, 1.0));
    cubepoints.push(normalFront);
    cubepoints.push(new vec4(x, y, z, 1.0));
    cubepoints.push(normalFront);
    cubepoints.push(new vec4(-x, y, z, 1.0));
    cubepoints.push(normalFront);
    cubepoints.push(new vec4(-x, y, z, 1.0));
    cubepoints.push(normalFront);
    cubepoints.push(new vec4(-x, -y, z, 1.0));
    cubepoints.push(normalFront);
    cubepoints.push(new vec4(x, -y, z, 1.0));
    cubepoints.push(normalFront);

    // Back face (z-)
    let normalBack = new vec4(0.0, 0.0, -1.0, 0.0);
    cubepoints.push(new vec4(-x, -y, -z, 1.0));
    cubepoints.push(normalBack);
    cubepoints.push(new vec4(-x, y, -z, 1.0));
    cubepoints.push(normalBack);
    cubepoints.push(new vec4(x, y, -z, 1.0));
    cubepoints.push(normalBack);
    cubepoints.push(new vec4(x, y, -z, 1.0));
    cubepoints.push(normalBack);
    cubepoints.push(new vec4(x, -y, -z, 1.0));
    cubepoints.push(normalBack);
    cubepoints.push(new vec4(-x, -y, -z, 1.0));
    cubepoints.push(normalBack);

    // Left face (x+)
    let normalLeft = new vec4(1.0, 0.0, 0.0, 0.0);
    cubepoints.push(new vec4(x, y, z, 1.0));
    cubepoints.push(normalLeft);
    cubepoints.push(new vec4(x, -y, z, 1.0));
    cubepoints.push(normalLeft);
    cubepoints.push(new vec4(x, -y, -z, 1.0));
    cubepoints.push(normalLeft);
    cubepoints.push(new vec4(x, -y, -z, 1.0));
    cubepoints.push(normalLeft);
    cubepoints.push(new vec4(x, y, -z, 1.0));
    cubepoints.push(normalLeft);
    cubepoints.push(new vec4(x, y, z, 1.0));
    cubepoints.push(normalLeft);

    // Right face (x-)
    let normalRight = new vec4(-1.0, 0.0, 0.0, 0.0);
    cubepoints.push(new vec4(-x, y, -z, 1.0));
    cubepoints.push(normalRight);
    cubepoints.push(new vec4(-x, -y, -z, 1.0));
    cubepoints.push(normalRight);
    cubepoints.push(new vec4(-x, -y, z, 1.0));
    cubepoints.push(normalRight);
    cubepoints.push(new vec4(-x, -y, z, 1.0));
    cubepoints.push(normalRight);
    cubepoints.push(new vec4(-x, y, z, 1.0));
    cubepoints.push(normalRight);
    cubepoints.push(new vec4(-x, y, -z, 1.0));
    cubepoints.push(normalRight);

    // Top face (y+)
    let normalTop = new vec4(0.0, 1.0, 0.0, 0.0);
    cubepoints.push(new vec4(x, y, z, 1.0));
    cubepoints.push(normalTop);
    cubepoints.push(new vec4(x, y, -z, 1.0));
    cubepoints.push(normalTop);
    cubepoints.push(new vec4(-x, y, -z, 1.0));
    cubepoints.push(normalTop);
    cubepoints.push(new vec4(-x, y, -z, 1.0));
    cubepoints.push(normalTop);
    cubepoints.push(new vec4(-x, y, z, 1.0));
    cubepoints.push(normalTop);
    cubepoints.push(new vec4(x, y, z, 1.0));
    cubepoints.push(normalTop);

    // Bottom face (y-)
    let normalBottom = new vec4(0.0, -1.0, 0.0, 0.0);
    cubepoints.push(new vec4(x, -y, -z, 1.0));
    cubepoints.push(normalBottom);
    cubepoints.push(new vec4(x, -y, z, 1.0));
    cubepoints.push(normalBottom);
    cubepoints.push(new vec4(-x, -y, z, 1.0));
    cubepoints.push(normalBottom);
    cubepoints.push(new vec4(-x, -y, z, 1.0));
    cubepoints.push(normalBottom);
    cubepoints.push(new vec4(-x, -y, -z, 1.0));
    cubepoints.push(normalBottom);
    cubepoints.push(new vec4(x, -y, -z, 1.0));
    cubepoints.push(normalBottom);

    return cubepoints;
}

/**
 * Creates all geometry (ground, car, wheels) and uploads to GPU buffer
 */
function makeCubeAndBuffer(){
    let cubepoints:vec4[] = [];

    // ========================================================================
    // Ground plane - large flat surface for the car to drive on
    // ========================================================================
    x = 30;
    y = 30;
    z = .6;

    // Two triangles forming a rectangle (ground plane)
    cubepoints.push(new vec4(-x, -y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));  // Normal pointing down
    cubepoints.push(new vec4(x, -y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));
    cubepoints.push(new vec4(-x, y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));
    cubepoints.push(new vec4(-x, y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));
    cubepoints.push(new vec4(x, -y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));
    cubepoints.push(new vec4(x, y, z, 1));
    cubepoints.push(new vec4(0.0, 0.0, -1.0, 0.0));

    // ========================================================================
    // Car body - rectangular box
    // ========================================================================
    x = .5;
    y = .25;
    z = 1;
    cubepoints.push(...makeCube(x,y,z));

    // ========================================================================
    // Wheel geometry - cylindrical tire shape using triangle fan
    // ========================================================================
    let wheelCenter = [0, 0, 0, 1.0];  // Center point for triangle fan
    cubepoints.push(new vec4(...wheelCenter));
    cubepoints.push(new vec4(1.0, 0.0, 0.0, 0.0));  // Normal along X-axis

    let wheelpoints = 10;          // Number of segments around wheel
    let wheelThickness = .2;       // Width of tire
    let wheelRadius = 0.35;        // Radius of tire

    // Create cylindrical wheel by stacking circular slices
    for (let slice = 0; slice <= 1; slice += .01) {
        // X position varies across tire width
        let x = wheelCenter[0] + (slice - .5) * wheelThickness;

        // Create circular cross-section
        for (let i = 0; i < wheelpoints; i++) {
            const angle = (i / wheelpoints) * 2 * Math.PI;
            const y = wheelCenter[1] + wheelRadius * Math.sin(angle);
            const z = wheelCenter[2] + wheelRadius * Math.cos(angle);

            cubepoints.push(new vec4(x, y, z, 1.0));

            // Calculate normal vector pointing outward from wheel center
            let ny = y - wheelCenter[1];
            let nz = z - wheelCenter[2];
            let len = Math.sqrt(ny*ny + nz*nz);
            cubepoints.push(new vec4(0, ny/len, nz/len, 0));
        }
    }

    // ========================================================================
    // Upload geometry to GPU
    // ========================================================================
    bufferId = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.bufferData(gl.ARRAY_BUFFER, flatten(cubepoints), gl.STATIC_DRAW);

    // Configure vertex attribute pointers
    // Data layout: position (16 bytes) + normal (16 bytes) = 32 bytes per vertex
    vPosition = gl.getAttribLocation(program, "vPosition");
    gl.vertexAttribPointer(vPosition, 4, gl.FLOAT, false, 32, 0);    // Offset 0
    gl.enableVertexAttribArray(vPosition);

    gl.vertexAttribPointer(vNormal, 4, gl.FLOAT, false, 32, 16);     // Offset 16
    gl.enableVertexAttribArray(vNormal);
}

// ============================================================================
// Animation Update Function - Called every frame
// ============================================================================
function update(){
    let dir = Math.abs(theta);      // Absolute angle for boundary checks
    let bound = 27;                 // Screen boundary limit
    let maxSpeed = 0.05;            // Movement speed per frame
    let wheelSpin = 5;              // Wheel rotation speed

    if (go) {
        // Track whether car successfully moved (for boundary collision)
        let movedX = false;
        let movedZ = false;

        if (forward) {
            // ================================================================
            // Forward movement with boundary checking
            // ================================================================

            // X-axis boundary checks (depends on current angle)
            if (theta > 0) {
                if (xoffset < bound || dir % 360 > 180) {
                    if (xoffset > -bound || dir % 360 < 180) {
                        xoffset += maxSpeed * (Math.sin(theta * Math.PI / 180));
                        movedX = true;
                    }
                }
            }
            else{
                if (xoffset < bound || dir % 360 < 180) {
                    if (xoffset > -bound || dir % 360 > 180) {
                        xoffset += maxSpeed * (Math.sin(theta * Math.PI / 180));
                        movedX = true;
                    }
                }
            }

            // Z-axis boundary checks
            if (zoffset >= -bound || (dir%360 > 270 || dir%360 < 90)) {
                if (zoffset <= bound || (dir%360 > 90 && dir%360 < 270)) {
                    zoffset += maxSpeed * Math.cos(theta * Math.PI / 180);
                    movedZ = true;
                }
            }

            // Rotate wheels forward
            wheelRotate += wheelSpin;
            if (wheelRotate >= 360) {
                wheelRotate -= 360;
            }
        }

        if (!forward) {
            // ================================================================
            // Backward movement (similar logic to forward but reversed)
            // ================================================================

            if (theta > 0) {
                if (xoffset < bound || dir % 360 < 180) {
                    if (xoffset > -bound || dir % 360 > 180) {
                        xoffset -= maxSpeed * (Math.sin(theta * Math.PI / 180));
                        movedX = true;
                    }
                }
            }
            else{
                if (xoffset < bound || dir % 360 > 180) {
                    if (xoffset > -bound || dir % 360 < 180) {
                        xoffset -= maxSpeed * (Math.sin(theta * Math.PI / 180));
                        movedX = true;
                    }
                }
            }

            if (zoffset >= -bound || (dir%360 < 270 && dir%360 > 90)) {
                if (zoffset <= bound || (dir%360 < 90 || dir%360 > 270)) {
                    zoffset -= maxSpeed * Math.cos(theta * Math.PI / 180);
                    movedZ = true;
                }
            }

            // Rotate wheels backward
            wheelRotate -= wheelSpin;
            if (wheelRotate <= 360) {
                wheelRotate += 360;
            }
        }

        // ====================================================================
        // Steering - adjust car angle based on direction and movement
        // ====================================================================
        if ((left && forward) || (right && !forward)) {
            theta += 1;
        }

        if ((right && forward) || (left && !forward)) {
            theta -= 1;
        }

        // Stop if car hit boundary
        if(!movedX || !movedZ){
            go = false;
        }
    }

    // Rotate emergency lights continuously
    emergencyR_theta += .05;
    emergencyB_theta += .05;

    // Request next animation frame
    requestAnimationFrame(render);
}

// ============================================================================
// Render Function - Draw entire scene
// ============================================================================
function render() {
    // Clear framebuffer and depth buffer
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // ========================================================================
    // Projection Matrix Setup
    // ========================================================================
    let p:mat4;
    if (camera == 1) {
        // Free camera - use adjustable zoom
        p = perspective(zoom, canvas.clientWidth / canvas.clientHeight, 1.0, 100.0);
    }
    else{
        // Fixed FOV for other camera modes
        p = perspective(45, canvas.clientWidth / canvas.clientHeight, 1.0, 100.0);
    }
    gl.uniformMatrix4fv(uproj, false, p.flatten());

    // ========================================================================
    // View Matrix Setup (Camera Position/Orientation)
    // ========================================================================
    let baseLook: mat4;

    if (camera == 1 && carCam == true) {
        // Free camera locked to follow car
        baseLook = lookAt(
            new vec4(0, 10, dolly, 1),                    // Eye position
            new vec4(xoffset, yoffset, zoffset, 1),       // Look at car
            new vec4(0, 1, 0, 0)                          // Up vector
        );
    }
    else if (camera == 1 && carCam == false) {
        // Free camera looking at world origin
        baseLook = lookAt(
            new vec4(0, 10, dolly, 1),
            new vec4(0, 0, 0, 1),
            new vec4(0, 1, 0, 0)
        );
    }
    else if (camera == 2) {
        // First-person POV from driver's perspective
        zoom = 45;

        // Calculate eye position (above car body)
        let eye = new vec4(xoffset, yoffset + y + y + 0.2, zoffset, 1);

        // Calculate forward direction (includes head rotation)
        let forward = new vec4(
            Math.sin(toradians(theta + headspin)),
            0,
            Math.cos(toradians(theta + headspin)),
            0
        );

        // Look at point ahead of eye
        let center = new vec4(
            eye[0] + forward[0],
            eye[1] + forward[1],
            eye[2] + forward[2],
            eye[3] + forward[3]
        );

        baseLook = lookAt(eye, center, new vec4(0, 1, 0, 0));
    }
    else if (camera == 3) {
        // Chase camera - follows behind car
        zoom = 45;
        let thetaRad = toradians(theta);

        let cameraDistance = 5;     // Distance behind car
        let cameraHeight = 1.2;     // Height above car

        // Calculate eye position behind car
        let eye = new vec4(
            xoffset - Math.sin(thetaRad) * cameraDistance,
            yoffset + y + y + cameraHeight,
            zoffset - Math.cos(thetaRad) * cameraDistance,
            1
        );

        baseLook = lookAt(
            eye,
            new vec4(xoffset, yoffset, zoffset, 1),  // Look at car center
            new vec4(0, 1, 0, 0)
        );
    }

    // ============================================================================
    // Overhead Stationary Light Setup
    // (Kept separate from beam array since they go through different calculations)
    // ============================================================================
    if(stationary) {
        // Light directly above origin
        gl.uniform4fv(light_position, baseLook.mult(new vec4(0.0, 20.0, 0.0, 1.0)));
        gl.uniform4fv(light_color, [1.0, 1.0, 1.0, 1.0]);
    }
    else{
        // Disable overhead light
        gl.uniform4fv(light_position, [0.0, 0.0, 0.0, 1.0]);
        gl.uniform4fv(light_color, [0.0, 0.0, 0.0, 1.0]);
    }

    // ========================================================================
    // Headlight and Emergency Light Setup
    // ========================================================================

    // Calculate car's forward direction vector
    let thetaRad = toradians(theta);
    let forwardX = Math.sin(thetaRad);
    let forwardZ = Math.cos(thetaRad);

    // Calculate car's right direction vector (perpendicular to forward)
    let rightX = Math.cos(thetaRad);
    let rightZ = -Math.sin(thetaRad);

    // Left headlight position (front-left of car)
    let headlightWorldPos = new vec4(
        xoffset + forwardX * .2 - rightX * .25,
        yoffset,
        zoffset + forwardZ * .2 - rightZ * .25,
        1
    );

    // Right headlight position (front-right of car)
    let headlight2WorldPos = new vec4(
        xoffset + forwardX * .2 + rightX * .25,
        yoffset,
        zoffset + forwardZ * .2 + rightZ * .25,
        1
    );

    // Headlight direction (pointing forward and slightly down)
    let headlightWorldDir = new vec4(
        forwardX,
        -.1,
        forwardZ,
        0
    );

    // Transform headlights from world space to eye space
    let headlightEyePos = baseLook.mult(headlightWorldPos);
    let headlight2EyePos = baseLook.mult(headlight2WorldPos);
    let headlightEyeDir = baseLook.mult(headlightWorldDir);

    // Emergency light position (top center of car)
    let emergencyWorldPos = new vec4(
        xoffset,
        yoffset + 1,
        zoffset,
        1
    );

    // Red emergency light direction (rotates continuously)
    let emergencyRWorldDir = new vec4(
        Math.sin(emergencyR_theta),
        -0.1,
        Math.cos(emergencyR_theta),
        0
    );

    // Blue emergency light direction (rotates opposite to red)
    const emergencyBWorldDir = new vec4(
        Math.sin(emergencyB_theta),
        -0.1,
        Math.cos(emergencyB_theta),
        0
    );

    // Pack all light positions into single array (4 lights total)
    const lightPositions = new Float32Array([
        ...headlightEyePos,
        ...headlight2EyePos,
        ...baseLook.mult(emergencyWorldPos),
        ...baseLook.mult(emergencyWorldPos),
    ]);

    // Pack all light directions
    const lightDirections = new Float32Array([
        ...headlightEyeDir,
        ...headlightEyeDir,
        ...baseLook.mult(emergencyRWorldDir),
        ...baseLook.mult(emergencyBWorldDir)
    ]);

    // Headlight color (yellow-white when enabled, black when off)
    let headlightCol:vec4;
    if(headlight){
        headlightCol = new vec4(.2, .2, 0.15, 1);
    }
    else{
        headlightCol = new vec4(0, 0, 0, 0);
    }

    // Emergency light colors (red and blue when enabled)
    let emergencyRCol:vec4;
    let emergencyBCol:vec4;
    if(emergency){
        emergencyRCol = new vec4(1, 0, 0, 1);      // Red
        emergencyBCol = new vec4(0, 0, 1, 1);      // Blue
    }
    else{
        emergencyRCol = new vec4(0, 0, 0, 0);
        emergencyBCol = new vec4(0, 0, 0, 0);
    }

    // Pack all light colors into single array
    const lightColors = new Float32Array([
        ...headlightCol,
        ...headlightCol,
        ...emergencyRCol,
        ...emergencyBCol,
    ]);

    // Upload spotlight parameters to shader
    gl.uniform4fv(beam_position, lightPositions);
    gl.uniform4fv(beam_direction, lightDirections);
    gl.uniform4fv(beam_color, lightColors);
    gl.uniform1f(beam_cutoff, Math.cos(toradians(15)));  // 15-degree cone
    gl.uniform1f(beam_exponent, 30);                      // Spotlight falloff

    // Set global ambient lighting (very dim)
    gl.uniform4fv(light_color, [.7, .7, .7, 1]);
    gl.uniform4fv(ambient_light, [.01, .01, .01, 1]);

    // ========================================================================
    // RENDER GROUND
    // ========================================================================
    let groundMV = baseLook;
    groundMV = groundMV.mult(rotateX(90));  // Rotate to horizontal

    // Set ground material properties (gray with moderate specularity)
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [0.5, .1, 0.7, 1.0]);
    gl.vertexAttrib4fv(vSpecularColor, [0.8, 0.8, 0.8, 1.0]);
    gl.vertexAttrib1f(vSpecularExponent, 32.0);

    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLES, 0, 6);  // Draw 2 triangles (6 vertices)

    // ========================================================================
    // RENDER DECORATIVE CIRCLES ON GROUND (for visual interest)
    // ========================================================================

    // Circle 1: Front-right area
    groundMV = baseLook;
    groundMV = groundMV.mult(translate(5, 0, 5)).mult(rotateY(90)).mult(scalem(5, 5, 5));
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);  // Red
    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // Circle 2: Back-left area
    groundMV = baseLook;
    groundMV = groundMV.mult(translate(-10, 0, 18)).mult(rotateY(90)).mult(scalem(5, 5, 5));
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // Circle 3: Front-left area
    groundMV = baseLook;
    groundMV = groundMV.mult(translate(-18, 0, -10)).mult(rotateY(90)).mult(scalem(5, 5, 5));
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // Circle 4: Back-right area
    groundMV = baseLook;
    groundMV = groundMV.mult(translate(7, 0, -20)).mult(rotateY(90)).mult(scalem(5, 5, 5));
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // Circle 5: Far-right area
    groundMV = baseLook;
    groundMV = groundMV.mult(translate(15, 0, 18)).mult(rotateY(90)).mult(scalem(5, 5, 5));
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, groundMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // ========================================================================
    // RENDER CAR BODY
    // ========================================================================
    let carMV = baseLook
        .mult(translate(xoffset, yoffset, zoffset))  // Position car
        .mult(rotateY(theta));                        // Rotate to face direction

    // Set car body material (cyan)
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [0.0, 1.0, 1.0, 1.0]);

    gl.uniformMatrix4fv(umv, false, carMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLES, 6, 36);  // Draw cube (36 vertices = 12 triangles)

    // ========================================================================
    // RENDER CAR HEAD (second cube on top)
    // ========================================================================
    let secondMV = carMV.mult(translate(0, y + y, z - (z / 2)));  // Position on top
    secondMV = secondMV.mult(scalem(.5, 1, .25));                 // Scale smaller
    secondMV = secondMV.mult(rotateY(headspin));                  // Apply head rotation

    gl.vertexAttrib4fv(vAmbientDiffuseColor, [0.0, 1.0, 1.0, 1.0]);  // Cyan
    gl.uniformMatrix4fv(umv, false, secondMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLES, 6, 36);

    secondMV = secondMV.mult(scalem(2, 1, 4));  // Restore scale for eyeball positioning

    // ========================================================================
    // RENDER EYEBALL (on front of head)
    // ========================================================================
    let eyeballMV = secondMV
        .mult(translate(0, 0.1, (z / 3)))     // Position on head front
        .mult(scalem(0.5, 0.5, 0.5))          // Scale to eyeball size
        .mult(rotateY(90));                    // Orient correctly

    gl.uniformMatrix4fv(umv, false, eyeballMV.flatten());
    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);  // Red eyeball
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);  // Draw as circle

    // ========================================================================
    // RENDER WHEELS (4 wheels total)
    // ========================================================================

    // FRONT LEFT WHEEL
    let wheelMV = carMV;
    // Apply steering rotation if turning
    if (go && left) wheelMV = wheelMV.mult(rotateZ(-10));
    if (go && right) wheelMV = wheelMV.mult(rotateZ(10));
    wheelMV = wheelMV.mult(translate(-x, -y, z))   // Position front-left
        .mult(rotateX(wheelRotate));                    // Apply wheel rotation

    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);  // Red wheels
    gl.uniformMatrix4fv(umv, false, wheelMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // FRONT RIGHT WHEEL
    wheelMV = carMV;
    if (go && left) wheelMV = wheelMV.mult(rotateZ(-10));
    if (go && right) wheelMV = wheelMV.mult(rotateZ(10));
    wheelMV = wheelMV.mult(translate(x, -y, z))    // Position front-right
        .mult(rotateX(wheelRotate))
        .mult(rotateY(180));                            // Flip to face outward

    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, wheelMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // BACK LEFT WHEEL (no steering rotation)
    wheelMV = carMV
        .mult(translate(-x, -y, -z))                // Position back-left
        .mult(rotateX(wheelRotate));

    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, wheelMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);

    // BACK RIGHT WHEEL (no steering rotation)
    wheelMV = carMV
        .mult(translate(x, -y, -z))                 // Position back-right
        .mult(rotateX(wheelRotate))
        .mult(rotateY(180));                            // Flip to face outward

    gl.vertexAttrib4fv(vAmbientDiffuseColor, [1.0, 0.0, 0.0, 1.0]);
    gl.uniformMatrix4fv(umv, false, wheelMV.flatten());
    gl.bindBuffer(gl.ARRAY_BUFFER, bufferId);
    gl.drawArrays(gl.TRIANGLE_FAN, 43, wp);
}

// ============================================================================
// CONTROLS SUMMARY
// ============================================================================
// Arrow Up/Down:  Move forward/backward
// Arrow Left/Right: Steer left/right
// Space:          Stop
// Q/W:            Zoom in/out (camera 1 only)
// A/S:            Dolly closer/farther (camera 1 only)
// 1/2/3:          Switch camera modes (free/POV/chase)
// F:              Toggle car tracking (camera 1)
// R:              Reset camera settings
// Z/X:            Rotate head left/right (POV mode)
// 0:              Toggle overhead light
// 9:              Toggle headlights
// 8:              Toggle emergency lights
// ============================================================================