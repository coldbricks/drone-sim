// A headset made of nothing: an OpenXR runtime for Windows and Direct3D 11. The real Chrome talks to it as if somebody had put a headset on, with all that comes with it: its own way of handing pictures over, the
// beat of the headset, the graphics card. Where the head and the hands are, which buttons are down, and what came back stands in a small file that both sides look into (State). vr_in_chrome.py builds and drives it.
// Only for tests, and only for a browser that is started with XR_RUNTIME_JSON pointing here. A headset that really hangs on this computer is never touched.
#define XR_USE_GRAPHICS_API_D3D11
#define XR_USE_PLATFORM_WIN32
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <unknwn.h>
#include <d3d11_1.h>
#include <dxgi1_6.h>
#include <wrl/client.h>
#include <openxr/openxr.h>
#include <openxr/openxr_platform.h>
#include <openxr/openxr_loader_negotiation.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <deque>
#include <map>
#include <mutex>
#include <string>
#include <vector>
using Microsoft::WRL::ComPtr;

#pragma pack(push, 4)
struct Hand { float aim[7], grip[7], trigger, squeeze, x, y; uint32_t buttons, there; }; // buttons: 1 A or X, 2 B or Y, 4 the stick
struct State {
  uint32_t want;                 // 0: it is worn, 1: taken off, 2: whoever wears it quits VR
  uint32_t width, height;        // of the picture for one eye
  float hz, tanOut, tanIn, tanUp, tanDown, ipd, head[7];
  Hand hand[2];
  uint32_t shot, shared, intel;  // shot: count up for a picture. shared: can other programs open its pictures? intel: it hangs on the graphics chip in the processor
  // what came back
  uint32_t instances, sessions, state, frames, empty, shotDone, format, texW, texH, haptics; // frames: with a picture, empty: without
  float strength;
  char profile[128], app[128], note[256];
  uint32_t n;
  float gap[8192], work[8192];   // ms from one finished picture to the next, and from being asked for it to being done
};
#pragma pack(pop)

static State* S = nullptr;
static std::recursive_mutex M;
static LARGE_INTEGER F;
static double now() { LARGE_INTEGER t; QueryPerformanceCounter(&t); return double(t.QuadPart) / double(F.QuadPart); }
static XrTime ns(double s) { return XrTime(s * 1e9); }
static void note(const char* t) { if (S) { strncpy_s(S->note, t, _TRUNCATE); } }

struct Action { XrActionType type; std::string name; std::vector<std::pair<XrPath, std::string>> at; };
struct ActionSet { std::string name; std::vector<Action*> all; };
struct Space { int kind; XrPosef off; Action* action; XrPath side; }; // kind: which of the fixed ones it is, or 0 for a hand
struct Chain { // three pictures that take turns
  std::vector<ComPtr<ID3D11Texture2D>> pics; XrSwapchainCreateInfo info; uint32_t next = 0; std::deque<uint32_t> out; uint32_t last = 0; };
struct Session { ComPtr<ID3D11Device> dev; XrSessionState st = XR_SESSION_STATE_UNKNOWN; bool run = false, quit = false, told = false; double tick = 0, asked = 0, done = 0; };
static std::deque<XrEventDataBuffer> events;
static std::vector<std::string> paths{""};
static std::map<std::string, uint32_t> suggested;
static Session* one = nullptr;
static std::string profile;

static XrPath path(const std::string& s) { for (size_t i = 1; i < paths.size(); i++) if (paths[i] == s) return i; paths.push_back(s); return paths.size() - 1; }

static XrQuaternionf mul(XrQuaternionf a, XrQuaternionf b) { return {a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z}; }
static XrVector3f turn(XrQuaternionf q, XrVector3f v) { XrQuaternionf r = mul(mul(q, {v.x, v.y, v.z, 0}), {-q.x, -q.y, -q.z, q.w}); return {r.x, r.y, r.z}; }
static XrPosef on(const XrPosef& a, const XrPosef& b) { XrVector3f p = turn(a.orientation, b.position); return {mul(a.orientation, b.orientation), {a.position.x + p.x, a.position.y + p.y, a.position.z + p.z}}; }
static XrPosef back(const XrPosef& a) { XrQuaternionf q{-a.orientation.x, -a.orientation.y, -a.orientation.z, a.orientation.w}; XrVector3f p = turn(q, a.position); return {q, {-p.x, -p.y, -p.z}}; }
static XrPosef pose(const float* f) { return {{f[3], f[4], f[5], f[6]}, {f[0], f[1], f[2]}}; }

static void say(XrSessionState st) {
  one->st = st; S->state = st;
  XrEventDataBuffer b{XR_TYPE_EVENT_DATA_BUFFER};
  auto* e = reinterpret_cast<XrEventDataSessionStateChanged*>(&b);
  *e = {XR_TYPE_EVENT_DATA_SESSION_STATE_CHANGED, nullptr, reinterpret_cast<XrSession>(one), st, ns(now())};
  events.push_back(b);
}
static void step() { // is it worn, taken off, or over?
  if (!one || !one->run) return;
  if (one->st == XR_SESSION_STATE_FOCUSED && S->want) { say(XR_SESSION_STATE_VISIBLE); say(XR_SESSION_STATE_SYNCHRONIZED); }
  if (one->st == XR_SESSION_STATE_SYNCHRONIZED && !S->want && !one->quit) { say(XR_SESSION_STATE_VISIBLE); say(XR_SESSION_STATE_FOCUSED); }
  if (one->st == XR_SESSION_STATE_SYNCHRONIZED && (S->want == 2 || one->quit)) say(XR_SESSION_STATE_STOPPING);
}

#define FN static XRAPI_ATTR XrResult XRAPI_CALL
template <class T, class G> static XrResult list(const std::vector<T>& v, uint32_t cap, uint32_t* n, G put) { *n = uint32_t(v.size()); if (!cap) return XR_SUCCESS; if (cap < v.size()) return XR_ERROR_SIZE_INSUFFICIENT; for (size_t i = 0; i < v.size(); i++) put(i, v[i]); return XR_SUCCESS; }

static const std::vector<std::pair<const char*, uint32_t>> EXT{{XR_KHR_D3D11_ENABLE_EXTENSION_NAME, XR_KHR_D3D11_enable_SPEC_VERSION}, {XR_KHR_WIN32_CONVERT_PERFORMANCE_COUNTER_TIME_EXTENSION_NAME, 1}, {"XR_EXT_win32_appcontainer_compatible", 1}};
FN EnumerateInstanceExtensionProperties(const char*, uint32_t cap, uint32_t* n, XrExtensionProperties* out) { return list(EXT, cap, n, [&](size_t i, auto& e) { strcpy_s(out[i].extensionName, e.first); out[i].extensionVersion = e.second; }); }
FN CreateInstance(const XrInstanceCreateInfo* c, XrInstance* out) {
  std::lock_guard g(M);
  for (uint32_t i = 0; i < c->enabledExtensionCount; i++) { bool ok = false; for (auto& e : EXT) ok |= !strcmp(e.first, c->enabledExtensionNames[i]); if (!ok) { note(c->enabledExtensionNames[i]); return XR_ERROR_EXTENSION_NOT_PRESENT; } }
  strncpy_s(S->app, c->applicationInfo.applicationName, _TRUNCATE);
  S->instances++;
  *out = reinterpret_cast<XrInstance>(uint64_t(0x1000 + S->instances));
  return XR_SUCCESS;
}
FN DestroyInstance(XrInstance) { return XR_SUCCESS; }
FN GetInstanceProperties(XrInstance, XrInstanceProperties* p) { p->runtimeVersion = XR_MAKE_VERSION(1, 0, 0); strcpy_s(p->runtimeName, "Made of nothing"); return XR_SUCCESS; }
FN PollEvent(XrInstance, XrEventDataBuffer* e) { std::lock_guard g(M); step(); if (events.empty()) return XR_EVENT_UNAVAILABLE; *e = events.front(); events.pop_front(); return XR_SUCCESS; }
FN ResultToString(XrInstance, XrResult r, char b[XR_MAX_RESULT_STRING_SIZE]) { sprintf_s(b, XR_MAX_RESULT_STRING_SIZE, "XrResult %d", int(r)); return XR_SUCCESS; }
FN StructureTypeToString(XrInstance, XrStructureType r, char b[XR_MAX_STRUCTURE_NAME_SIZE]) { sprintf_s(b, XR_MAX_STRUCTURE_NAME_SIZE, "XrStructureType %d", int(r)); return XR_SUCCESS; }
FN GetSystem(XrInstance, const XrSystemGetInfo* i, XrSystemId* id) { if (i->formFactor != XR_FORM_FACTOR_HEAD_MOUNTED_DISPLAY) return XR_ERROR_FORM_FACTOR_UNSUPPORTED; *id = 1; return XR_SUCCESS; }
FN GetSystemProperties(XrInstance, XrSystemId, XrSystemProperties* p) { p->systemId = 1; p->vendorId = 0; strcpy_s(p->systemName, "Made of nothing"); p->graphicsProperties = {16384, 16384, 16}; p->trackingProperties = {XR_TRUE, XR_TRUE}; return XR_SUCCESS; }
FN EnumerateEnvironmentBlendModes(XrInstance, XrSystemId, XrViewConfigurationType, uint32_t cap, uint32_t* n, XrEnvironmentBlendMode* out) { return list(std::vector{XR_ENVIRONMENT_BLEND_MODE_OPAQUE}, cap, n, [&](size_t i, auto e) { out[i] = e; }); }

static ComPtr<IDXGIAdapter1> adapter() {
  ComPtr<IDXGIFactory1> f; CreateDXGIFactory1(IID_PPV_ARGS(&f));
  ComPtr<IDXGIAdapter1> a, first;
  for (UINT i = 0; f && f->EnumAdapters1(i, &a) != DXGI_ERROR_NOT_FOUND; i++) { DXGI_ADAPTER_DESC1 d; a->GetDesc1(&d); if (!first) first = a; if (d.VendorId == (S->intel ? 0x8086u : 0x10DEu)) return a; }
  return first;
}
FN GetD3D11GraphicsRequirementsKHR(XrInstance, XrSystemId, XrGraphicsRequirementsD3D11KHR* r) { auto a = adapter(); if (!a) return XR_ERROR_RUNTIME_FAILURE; DXGI_ADAPTER_DESC1 d; a->GetDesc1(&d); r->adapterLuid = d.AdapterLuid; r->minFeatureLevel = D3D_FEATURE_LEVEL_11_0; return XR_SUCCESS; }

FN CreateSession(XrInstance, const XrSessionCreateInfo* c, XrSession* out) {
  std::lock_guard g(M);
  const auto* b = reinterpret_cast<const XrBaseInStructure*>(c->next);
  while (b && b->type != XR_TYPE_GRAPHICS_BINDING_D3D11_KHR) b = b->next;
  if (!b) return XR_ERROR_GRAPHICS_DEVICE_INVALID;
  one = new Session(); one->dev = reinterpret_cast<const XrGraphicsBindingD3D11KHR*>(b)->device;
  S->sessions++; S->n = S->frames = S->empty = 0; events.clear();
  say(XR_SESSION_STATE_IDLE); say(XR_SESSION_STATE_READY);
  *out = reinterpret_cast<XrSession>(one);
  return XR_SUCCESS;
}
FN DestroySession(XrSession s) { std::lock_guard g(M); if (reinterpret_cast<Session*>(s) == one) { one = nullptr; S->state = 0; } return XR_SUCCESS; }
FN BeginSession(XrSession, const XrSessionBeginInfo*) { std::lock_guard g(M); one->run = true; one->tick = now(); return XR_SUCCESS; }
FN EndSession(XrSession) { std::lock_guard g(M); one->run = false; say(XR_SESSION_STATE_IDLE); say(XR_SESSION_STATE_EXITING); return XR_SUCCESS; }
FN RequestExitSession(XrSession) { std::lock_guard g(M); if (!one->run) return XR_ERROR_SESSION_NOT_RUNNING; one->quit = true; if (one->st == XR_SESSION_STATE_FOCUSED) say(XR_SESSION_STATE_VISIBLE); if (one->st == XR_SESSION_STATE_VISIBLE) say(XR_SESSION_STATE_SYNCHRONIZED); step(); return XR_SUCCESS; }

FN EnumerateReferenceSpaces(XrSession, uint32_t cap, uint32_t* n, XrReferenceSpaceType* out) { return list(std::vector{XR_REFERENCE_SPACE_TYPE_VIEW, XR_REFERENCE_SPACE_TYPE_LOCAL, XR_REFERENCE_SPACE_TYPE_STAGE}, cap, n, [&](size_t i, auto e) { out[i] = e; }); }
FN CreateReferenceSpace(XrSession, const XrReferenceSpaceCreateInfo* c, XrSpace* out) { if (c->referenceSpaceType > 3) return XR_ERROR_REFERENCE_SPACE_UNSUPPORTED; *out = reinterpret_cast<XrSpace>(new Space{int(c->referenceSpaceType), c->poseInReferenceSpace, nullptr, 0}); return XR_SUCCESS; }
FN GetReferenceSpaceBoundsRect(XrSession, XrReferenceSpaceType t, XrExtent2Df* b) { if (t != XR_REFERENCE_SPACE_TYPE_STAGE) { *b = {0, 0}; return XR_SPACE_BOUNDS_UNAVAILABLE; } *b = {2.f, 2.f}; return XR_SUCCESS; }
FN CreateActionSpace(XrSession, const XrActionSpaceCreateInfo* c, XrSpace* out) { *out = reinterpret_cast<XrSpace>(new Space{0, c->poseInActionSpace, reinterpret_cast<Action*>(c->action), c->subactionPath}); return XR_SUCCESS; }
FN DestroySpace(XrSpace s) { delete reinterpret_cast<Space*>(s); return XR_SUCCESS; }

static bool has(const std::string& s, const char* t) { return s.find(t) != std::string::npos; }
static const Hand* bound(Action* a, XrPath side, std::string* what) { // which part of which hand is meant
  const XrPath p = path(profile);
  for (auto& [pr, at] : a->at) if (pr == p && (!side || at.rfind(paths[side], 0) == 0)) { *what = at; return &S->hand[has(at, "/right/")]; }
  return nullptr;
}
static bool where(const Space* s, XrPosef* out) {
  XrPosef base{{0, 0, 0, 1}, {0, 0, 0}};
  if (s->kind == XR_REFERENCE_SPACE_TYPE_VIEW) base = pose(S->head);
  else if (s->kind == XR_REFERENCE_SPACE_TYPE_LOCAL) base.position.y = 1.6f;
  else if (!s->kind) { std::string at; const Hand* h = bound(s->action, s->side, &at); if (!h || !h->there) return false; base = pose(has(at, "/aim/") ? h->aim : h->grip); }
  *out = on(base, s->off);
  return true;
}
static const XrSpaceLocationFlags ALL = XR_SPACE_LOCATION_ORIENTATION_VALID_BIT | XR_SPACE_LOCATION_POSITION_VALID_BIT | XR_SPACE_LOCATION_ORIENTATION_TRACKED_BIT | XR_SPACE_LOCATION_POSITION_TRACKED_BIT;
FN LocateSpace(XrSpace s, XrSpace b, XrTime, XrSpaceLocation* l) {
  std::lock_guard g(M);
  XrPosef p, q; const bool ok = where(reinterpret_cast<Space*>(s), &p) && where(reinterpret_cast<Space*>(b), &q);
  l->locationFlags = ok ? ALL : 0; l->pose = ok ? on(back(q), p) : XrPosef{{0, 0, 0, 1}, {0, 0, 0}};
  for (auto* x = reinterpret_cast<XrBaseOutStructure*>(l->next); x; x = x->next) if (x->type == XR_TYPE_SPACE_VELOCITY) reinterpret_cast<XrSpaceVelocity*>(x)->velocityFlags = 0;
  return XR_SUCCESS;
}

FN EnumerateViewConfigurations(XrInstance, XrSystemId, uint32_t cap, uint32_t* n, XrViewConfigurationType* out) { return list(std::vector{XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO}, cap, n, [&](size_t i, auto e) { out[i] = e; }); }
FN GetViewConfigurationProperties(XrInstance, XrSystemId, XrViewConfigurationType t, XrViewConfigurationProperties* p) { p->viewConfigurationType = t; p->fovMutable = XR_TRUE; return XR_SUCCESS; }
FN EnumerateViewConfigurationViews(XrInstance, XrSystemId, XrViewConfigurationType t, uint32_t cap, uint32_t* n, XrViewConfigurationView* v) {
  *n = 2; if (t != XR_VIEW_CONFIGURATION_TYPE_PRIMARY_STEREO) return XR_ERROR_VIEW_CONFIGURATION_TYPE_UNSUPPORTED; if (!cap) return XR_SUCCESS; if (cap < 2) return XR_ERROR_SIZE_INSUFFICIENT;
  for (int i = 0; i < 2; i++) { v[i].recommendedImageRectWidth = S->width; v[i].recommendedImageRectHeight = S->height; v[i].maxImageRectWidth = v[i].maxImageRectHeight = 8192; v[i].recommendedSwapchainSampleCount = 1; v[i].maxSwapchainSampleCount = 4; }
  return XR_SUCCESS;
}
FN LocateViews(XrSession, const XrViewLocateInfo* i, XrViewState* st, uint32_t cap, uint32_t* n, XrView* v) {
  std::lock_guard g(M);
  *n = 2; if (!cap) return XR_SUCCESS; if (cap < 2) return XR_ERROR_SIZE_INSUFFICIENT;
  XrPosef q; where(reinterpret_cast<Space*>(i->space), &q); st->viewStateFlags = ALL;
  for (int e = 0; e < 2; e++) {
    v[e].pose = on(back(q), on(pose(S->head), {{0, 0, 0, 1}, {(e ? .5f : -.5f) * S->ipd, 0, 0}}));
    const float o = std::atan(S->tanOut), in = std::atan(S->tanIn);
    v[e].fov = {-(e ? in : o), e ? o : in, std::atan(S->tanUp), -std::atan(S->tanDown)};
  }
  return XR_SUCCESS;
}

static void flush() { ComPtr<ID3D11DeviceContext> x; one->dev->GetImmediateContext(&x); x->Flush(); } // what was drawn goes to the card right away, as with every real one
FN EnumerateSwapchainFormats(XrSession, uint32_t cap, uint32_t* n, int64_t* out) { return list(std::vector<int64_t>{DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, DXGI_FORMAT_B8G8R8A8_UNORM_SRGB, DXGI_FORMAT_R8G8B8A8_UNORM, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_FORMAT_D32_FLOAT, DXGI_FORMAT_D24_UNORM_S8_UINT}, cap, n, [&](size_t i, auto e) { out[i] = e; }); }
FN CreateSwapchain(XrSession, const XrSwapchainCreateInfo* c, XrSwapchain* out) {
  std::lock_guard g(M);
  auto* s = new Chain(); s->info = *c;
  DXGI_FORMAT f = DXGI_FORMAT(c->format);
  if (!S->shared) f = f == DXGI_FORMAT_R8G8B8A8_UNORM_SRGB || f == DXGI_FORMAT_R8G8B8A8_UNORM ? DXGI_FORMAT_R8G8B8A8_TYPELESS : f == DXGI_FORMAT_B8G8R8A8_UNORM_SRGB || f == DXGI_FORMAT_B8G8R8A8_UNORM ? DXGI_FORMAT_B8G8R8A8_TYPELESS : f;
  D3D11_TEXTURE2D_DESC d{c->width, c->height, c->mipCount, c->arraySize * c->faceCount, f, {c->sampleCount, 0}, D3D11_USAGE_DEFAULT, 0, 0, S->shared ? UINT(D3D11_RESOURCE_MISC_SHARED_NTHANDLE | D3D11_RESOURCE_MISC_SHARED_KEYEDMUTEX) : 0u};
  if (c->usageFlags & XR_SWAPCHAIN_USAGE_COLOR_ATTACHMENT_BIT) d.BindFlags |= D3D11_BIND_RENDER_TARGET;
  if (c->usageFlags & XR_SWAPCHAIN_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT) d.BindFlags |= D3D11_BIND_DEPTH_STENCIL;
  if (c->usageFlags & XR_SWAPCHAIN_USAGE_SAMPLED_BIT || S->shared) d.BindFlags |= D3D11_BIND_SHADER_RESOURCE;
  for (int i = 0; i < 3; i++) { ComPtr<ID3D11Texture2D> t; if (FAILED(one->dev->CreateTexture2D(&d, nullptr, &t))) { note("no texture"); delete s; return XR_ERROR_RUNTIME_FAILURE; } s->pics.push_back(t); }
  S->format = uint32_t(c->format); S->texW = c->width; S->texH = c->height;
  *out = reinterpret_cast<XrSwapchain>(s);
  return XR_SUCCESS;
}
FN DestroySwapchain(XrSwapchain s) { std::lock_guard g(M); delete reinterpret_cast<Chain*>(s); return XR_SUCCESS; }
FN EnumerateSwapchainImages(XrSwapchain s, uint32_t cap, uint32_t* n, XrSwapchainImageBaseHeader* out) { auto* p = reinterpret_cast<XrSwapchainImageD3D11KHR*>(out); return list(reinterpret_cast<Chain*>(s)->pics, cap, n, [&](size_t i, auto& e) { p[i].texture = e.Get(); }); }
FN AcquireSwapchainImage(XrSwapchain s, const XrSwapchainImageAcquireInfo*, uint32_t* i) { std::lock_guard g(M); auto* c = reinterpret_cast<Chain*>(s); *i = c->next; c->out.push_back(c->next); c->next = (c->next + 1) % 3; return XR_SUCCESS; }
FN WaitSwapchainImage(XrSwapchain, const XrSwapchainImageWaitInfo*) { return XR_SUCCESS; }
FN ReleaseSwapchainImage(XrSwapchain s, const XrSwapchainImageReleaseInfo*) { std::lock_guard g(M); auto* c = reinterpret_cast<Chain*>(s); if (c->out.empty()) return XR_ERROR_CALL_ORDER_INVALID; c->last = c->out.front(); c->out.pop_front(); flush(); return XR_SUCCESS; }

FN WaitFrame(XrSession, const XrFrameWaitInfo*, XrFrameState* f) {
  double until, period = 1. / S->hz;
  { std::lock_guard g(M); step(); const double t = now(); one->tick += period; if (one->tick < t) one->tick += std::ceil((t - one->tick) / period) * period; until = one->tick; } // too late for this beat: then the next one
  static HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
  const double left = until - now() - .0005;
  if (left > 0) { LARGE_INTEGER d; d.QuadPart = -LONGLONG(left * 1e7); SetWaitableTimer(timer, &d, 0, nullptr, nullptr, FALSE); WaitForSingleObject(timer, 100); }
  while (now() < until) YieldProcessor();
  std::lock_guard g(M);
  one->asked = now();
  f->predictedDisplayTime = ns(until + 2 * period); f->predictedDisplayPeriod = ns(period); f->shouldRender = one->st == XR_SESSION_STATE_VISIBLE || one->st == XR_SESSION_STATE_FOCUSED;
  return XR_SUCCESS;
}
FN BeginFrame(XrSession, const XrFrameBeginInfo*) { return XR_SUCCESS; }

/** What one eye gets, into a file: how wide and high, then the pixels. */
static void keep(const XrCompositionLayerProjectionView& v, int eye) {
  auto* c = reinterpret_cast<Chain*>(v.subImage.swapchain); auto& r = v.subImage.imageRect; auto& t = c->pics[c->last];
  D3D11_TEXTURE2D_DESC d; t->GetDesc(&d); d.Width = r.extent.width; d.Height = r.extent.height; d.MipLevels = d.ArraySize = 1; d.Usage = D3D11_USAGE_STAGING; d.BindFlags = d.MiscFlags = 0; d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
  ComPtr<ID3D11Texture2D> s; ComPtr<ID3D11DeviceContext> x; one->dev->GetImmediateContext(&x);
  if (FAILED(one->dev->CreateTexture2D(&d, nullptr, &s))) return note("no staging texture");
  ComPtr<IDXGIKeyedMutex> m; if (S->shared && SUCCEEDED(t.As(&m))) m->AcquireSync(0, 200);
  D3D11_BOX b{UINT(r.offset.x), UINT(r.offset.y), 0, UINT(r.offset.x + r.extent.width), UINT(r.offset.y + r.extent.height), 1};
  x->CopySubresourceRegion(s.Get(), 0, 0, 0, 0, t.Get(), v.subImage.imageArrayIndex * c->info.mipCount, &b);
  if (m) m->ReleaseSync(0);
  D3D11_MAPPED_SUBRESOURCE p; if (FAILED(x->Map(s.Get(), 0, D3D11_MAP_READ, 0, &p))) return note("cannot read it");
  char name[600], at[512]; GetEnvironmentVariableA("HEADSET", at, 512); sprintf_s(name, "%s.eye%d", at, eye);
  FILE* f = nullptr; if (!fopen_s(&f, name, "wb") && f) { uint32_t h[3]{d.Width, d.Height, uint32_t(c->info.format)}; fwrite(h, 4, 3, f); for (UINT y = 0; y < d.Height; y++) fwrite(static_cast<char*>(p.pData) + size_t(y) * p.RowPitch, 4, d.Width, f); fclose(f); }
  x->Unmap(s.Get(), 0);
}
FN EndFrame(XrSession, const XrFrameEndInfo* e) {
  std::lock_guard g(M);
  if (one->st == XR_SESSION_STATE_READY) say(XR_SESSION_STATE_SYNCHRONIZED);
  step();
  const XrCompositionLayerProjection* l = nullptr;
  for (uint32_t i = 0; i < e->layerCount; i++) if (e->layers[i]->type == XR_TYPE_COMPOSITION_LAYER_PROJECTION && !l) l = reinterpret_cast<const XrCompositionLayerProjection*>(e->layers[i]);
  if (!l) { S->empty++; return XR_SUCCESS; }
  flush();
  const double t = now();
  if (S->n < 8192) { S->gap[S->n] = one->done ? float((t - one->done) * 1000) : 0; S->work[S->n] = float((t - one->asked) * 1000); S->n++; }
  one->done = t; S->frames++;
  if (S->shot != S->shotDone) { for (uint32_t i = 0; i < l->viewCount && i < 2; i++) keep(l->views[i], int(i)); S->shotDone = S->shot; }
  return XR_SUCCESS;
}

FN StringToPath(XrInstance, const char* s, XrPath* p) { std::lock_guard g(M); *p = path(s); return XR_SUCCESS; }
FN PathToString(XrInstance, XrPath p, uint32_t cap, uint32_t* n, char* b) { std::lock_guard g(M); if (!p || p >= paths.size()) return XR_ERROR_PATH_INVALID; *n = uint32_t(paths[p].size()) + 1; if (!cap) return XR_SUCCESS; if (cap < *n) return XR_ERROR_SIZE_INSUFFICIENT; strcpy_s(b, cap, paths[p].c_str()); return XR_SUCCESS; }
FN CreateActionSet(XrInstance, const XrActionSetCreateInfo* c, XrActionSet* o) { *o = reinterpret_cast<XrActionSet>(new ActionSet{c->actionSetName, {}}); return XR_SUCCESS; }
FN DestroyActionSet(XrActionSet) { return XR_SUCCESS; }
FN CreateAction(XrActionSet s, const XrActionCreateInfo* c, XrAction* o) { auto* a = new Action{c->actionType, c->actionName, {}}; reinterpret_cast<ActionSet*>(s)->all.push_back(a); *o = reinterpret_cast<XrAction>(a); return XR_SUCCESS; }
FN DestroyAction(XrAction) { return XR_SUCCESS; }
FN SuggestInteractionProfileBindings(XrInstance, const XrInteractionProfileSuggestedBinding* b) {
  std::lock_guard g(M);
  if (b->interactionProfile >= paths.size()) return XR_ERROR_PATH_INVALID;
  suggested[paths[b->interactionProfile]] = b->countSuggestedBindings;
  for (uint32_t i = 0; i < b->countSuggestedBindings; i++) { auto& x = b->suggestedBindings[i]; auto& at = reinterpret_cast<Action*>(x.action)->at; at.emplace_back(b->interactionProfile, paths[x.binding]); }
  return XR_SUCCESS;
}
FN AttachSessionActionSets(XrSession, const XrSessionActionSetsAttachInfo*) {
  std::lock_guard g(M);
  for (const char* p : {"/interaction_profiles/meta/touch_controller_plus", "/interaction_profiles/meta/touch_plus_controller", "/interaction_profiles/oculus/touch_controller", "/interaction_profiles/khr/simple_controller"}) if (suggested.count(p)) { profile = p; break; }
  strncpy_s(S->profile, profile.c_str(), _TRUNCATE);
  XrEventDataBuffer b{XR_TYPE_EVENT_DATA_BUFFER}; auto* e = reinterpret_cast<XrEventDataInteractionProfileChanged*>(&b); *e = {XR_TYPE_EVENT_DATA_INTERACTION_PROFILE_CHANGED, nullptr, reinterpret_cast<XrSession>(one)}; events.push_back(b);
  return XR_SUCCESS;
}
FN GetCurrentInteractionProfile(XrSession, XrPath top, XrInteractionProfileState* s) { std::lock_guard g(M); const auto& t = paths[top]; s->interactionProfile = (t == "/user/hand/left" && S->hand[0].there) || (t == "/user/hand/right" && S->hand[1].there) ? path(profile) : XR_NULL_PATH; return XR_SUCCESS; }
static float level(Action* a, XrPath side, bool* ok, bool y = false) {
  std::string at; const Hand* h = bound(a, side, &at); *ok = h && h->there && one && one->st == XR_SESSION_STATE_FOCUSED;
  if (!*ok) return 0;
  if (has(at, "/trigger")) return has(at, "/touch") ? h->trigger > 0 : h->trigger;
  if (has(at, "/squeeze")) return h->squeeze;
  if (has(at, "/thumbstick/click")) return (h->buttons & 4) != 0;
  if (has(at, "/thumbstick/touch")) return h->x != 0 || h->y != 0 || h->buttons & 4;
  if (has(at, "/thumbstick")) return y ? h->y : h->x;
  if (has(at, "/x/") || has(at, "/a/")) return (h->buttons & 1) != 0;
  if (has(at, "/y/") || has(at, "/b/")) return (h->buttons & 2) != 0;
  return 0;
}
FN GetActionStateBoolean(XrSession, const XrActionStateGetInfo* i, XrActionStateBoolean* s) { std::lock_guard g(M); bool ok; const float v = level(reinterpret_cast<Action*>(i->action), i->subactionPath, &ok); s->currentState = v > .5f; s->changedSinceLastSync = XR_FALSE; s->lastChangeTime = 0; s->isActive = ok; return XR_SUCCESS; }
FN GetActionStateFloat(XrSession, const XrActionStateGetInfo* i, XrActionStateFloat* s) { std::lock_guard g(M); bool ok; s->currentState = level(reinterpret_cast<Action*>(i->action), i->subactionPath, &ok); s->changedSinceLastSync = XR_FALSE; s->lastChangeTime = 0; s->isActive = ok; return XR_SUCCESS; }
FN GetActionStateVector2f(XrSession, const XrActionStateGetInfo* i, XrActionStateVector2f* s) { std::lock_guard g(M); bool ok; auto* a = reinterpret_cast<Action*>(i->action); s->currentState = {level(a, i->subactionPath, &ok), level(a, i->subactionPath, &ok, true)}; s->changedSinceLastSync = XR_FALSE; s->lastChangeTime = 0; s->isActive = ok; return XR_SUCCESS; }
FN GetActionStatePose(XrSession, const XrActionStateGetInfo* i, XrActionStatePose* s) { std::lock_guard g(M); std::string at; const Hand* h = bound(reinterpret_cast<Action*>(i->action), i->subactionPath, &at); s->isActive = h && h->there; return XR_SUCCESS; }
FN SyncActions(XrSession, const XrActionsSyncInfo*) { return one && one->st == XR_SESSION_STATE_FOCUSED ? XR_SUCCESS : XR_SESSION_NOT_FOCUSED; }
FN EnumerateBoundSourcesForAction(XrSession, const XrBoundSourcesForActionEnumerateInfo*, uint32_t, uint32_t* n, XrPath*) { *n = 0; return XR_SUCCESS; }
FN GetInputSourceLocalizedName(XrSession, const XrInputSourceLocalizedNameGetInfo*, uint32_t cap, uint32_t* n, char* b) { *n = 1; if (cap) *b = 0; return XR_SUCCESS; }
FN ApplyHapticFeedback(XrSession, const XrHapticActionInfo*, const XrHapticBaseHeader* h) { std::lock_guard g(M); S->haptics++; if (h->type == XR_TYPE_HAPTIC_VIBRATION) S->strength = reinterpret_cast<const XrHapticVibration*>(h)->amplitude; return XR_SUCCESS; }
FN StopHapticFeedback(XrSession, const XrHapticActionInfo*) { return XR_SUCCESS; }
FN ConvertWin32PerformanceCounterToTimeKHR(XrInstance, const LARGE_INTEGER* c, XrTime* t) { *t = ns(double(c->QuadPart) / double(F.QuadPart)); return XR_SUCCESS; }
FN ConvertTimeToWin32PerformanceCounterKHR(XrInstance, XrTime t, LARGE_INTEGER* c) { c->QuadPart = LONGLONG(double(t) * 1e-9 * double(F.QuadPart)); return XR_SUCCESS; }

FN GetInstanceProcAddr(XrInstance, const char* name, PFN_xrVoidFunction* f) {
#define IS(x) if (!strcmp(name, "xr" #x)) { *f = reinterpret_cast<PFN_xrVoidFunction>(static_cast<PFN_xr##x>(x)); return XR_SUCCESS; }
  IS(EnumerateInstanceExtensionProperties) IS(CreateInstance) IS(DestroyInstance) IS(GetInstanceProperties) IS(PollEvent) IS(ResultToString) IS(StructureTypeToString) IS(GetSystem) IS(GetSystemProperties) IS(EnumerateEnvironmentBlendModes) IS(CreateSession) IS(DestroySession)
  IS(EnumerateReferenceSpaces) IS(CreateReferenceSpace) IS(GetReferenceSpaceBoundsRect) IS(CreateActionSpace) IS(LocateSpace) IS(DestroySpace) IS(EnumerateViewConfigurations) IS(GetViewConfigurationProperties) IS(EnumerateViewConfigurationViews) IS(EnumerateSwapchainFormats)
  IS(CreateSwapchain) IS(DestroySwapchain) IS(EnumerateSwapchainImages) IS(AcquireSwapchainImage) IS(WaitSwapchainImage) IS(ReleaseSwapchainImage) IS(BeginSession) IS(EndSession) IS(RequestExitSession) IS(WaitFrame) IS(BeginFrame) IS(EndFrame) IS(LocateViews) IS(StringToPath)
  IS(PathToString) IS(CreateActionSet) IS(DestroyActionSet) IS(CreateAction) IS(DestroyAction) IS(SuggestInteractionProfileBindings) IS(AttachSessionActionSets) IS(GetCurrentInteractionProfile) IS(GetActionStateBoolean) IS(GetActionStateFloat) IS(GetActionStateVector2f) IS(GetActionStatePose)
  IS(SyncActions) IS(EnumerateBoundSourcesForAction) IS(GetInputSourceLocalizedName) IS(ApplyHapticFeedback) IS(StopHapticFeedback) IS(GetD3D11GraphicsRequirementsKHR) IS(ConvertWin32PerformanceCounterToTimeKHR) IS(ConvertTimeToWin32PerformanceCounterKHR) IS(GetInstanceProcAddr)
  *f = nullptr;
  return XR_ERROR_FUNCTION_UNSUPPORTED;
}

extern "C" __declspec(dllexport) XrResult XRAPI_CALL xrNegotiateLoaderRuntimeInterface(const XrNegotiateLoaderInfo*, XrNegotiateRuntimeRequest* r) {
  QueryPerformanceFrequency(&F);
  if (!S) {
    char at[512]; if (!GetEnvironmentVariableA("HEADSET", at, 512)) return XR_ERROR_INITIALIZATION_FAILED;
    HANDLE f = CreateFileA(at, GENERIC_READ | GENERIC_WRITE, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, 0, nullptr); if (f == INVALID_HANDLE_VALUE) return XR_ERROR_INITIALIZATION_FAILED;
    HANDLE m = CreateFileMappingA(f, nullptr, PAGE_READWRITE, 0, sizeof(State), nullptr); S = m ? static_cast<State*>(MapViewOfFile(m, FILE_MAP_ALL_ACCESS, 0, 0, sizeof(State))) : nullptr; if (!S) return XR_ERROR_INITIALIZATION_FAILED;
  }
  r->getInstanceProcAddr = GetInstanceProcAddr; r->runtimeInterfaceVersion = XR_CURRENT_LOADER_RUNTIME_VERSION; r->runtimeApiVersion = XR_CURRENT_API_VERSION;
  return XR_SUCCESS;
}
