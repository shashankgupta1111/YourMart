#import <CoreLocation/CoreLocation.h>
#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>

@interface DeviceLocationModule : NSObject <RCTBridgeModule, CLLocationManagerDelegate>
@property (nonatomic, strong, nullable) CLLocationManager *locationManager;
@property (nonatomic, copy, nullable) RCTPromiseResolveBlock pendingResolve;
@property (nonatomic, copy, nullable) RCTPromiseRejectBlock pendingReject;
@property (nonatomic, strong, nullable) NSTimer *timeoutTimer;
@end

@implementation DeviceLocationModule

RCT_EXPORT_MODULE(DeviceLocation);

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (void)cleanupPending
{
  [self.timeoutTimer invalidate];
  self.timeoutTimer = nil;
  [self.locationManager stopUpdatingLocation];
  self.pendingResolve = nil;
  self.pendingReject = nil;
}

- (void)resolveWithLocation:(CLLocation *)location
{
  if (self.pendingResolve == nil) {
    return;
  }
  RCTPromiseResolveBlock resolve = self.pendingResolve;
  [self cleanupPending];
  resolve(@{
    @"latitude": @(location.coordinate.latitude),
    @"longitude": @(location.coordinate.longitude),
    @"accuracy": @(location.horizontalAccuracy),
  });
}

- (void)rejectWithCode:(NSString *)code message:(NSString *)message
{
  if (self.pendingReject == nil) {
    return;
  }
  RCTPromiseRejectBlock reject = self.pendingReject;
  [self cleanupPending];
  reject(code, message, nil);
}

- (void)handleTimeout
{
  CLLocation *cached = self.locationManager.location;
  if (cached != nil && cached.horizontalAccuracy >= 0) {
    [self resolveWithLocation:cached];
    return;
  }
  [self rejectWithCode:@"TIMEOUT" message:@"Timed out waiting for a GPS fix"];
}

RCT_EXPORT_METHOD(getCurrentPosition:(double)timeoutMs
                  resolver:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    if (self.pendingReject != nil) {
      [self rejectWithCode:@"CANCELLED" message:@"Superseded by a newer location request"];
    }

    if (self.locationManager == nil) {
      self.locationManager = [[CLLocationManager alloc] init];
      self.locationManager.delegate = self;
      self.locationManager.desiredAccuracy = kCLLocationAccuracyBest;
    }

    CLAuthorizationStatus status;
    if (@available(iOS 14.0, *)) {
      status = self.locationManager.authorizationStatus;
    } else {
      status = [CLLocationManager authorizationStatus];
    }

    if (status == kCLAuthorizationStatusDenied || status == kCLAuthorizationStatusRestricted) {
      reject(@"PERMISSION_DENIED", @"Location permission is denied", nil);
      return;
    }

    self.pendingResolve = resolve;
    self.pendingReject = reject;

    double clampedSeconds = MIN(15.0, MAX(2.0, timeoutMs / 1000.0));
    self.timeoutTimer = [NSTimer scheduledTimerWithTimeInterval:clampedSeconds
                                                         target:self
                                                       selector:@selector(handleTimeout)
                                                       userInfo:nil
                                                        repeats:NO];

    if (status == kCLAuthorizationStatusNotDetermined) {
      [self.locationManager requestWhenInUseAuthorization];
    } else {
      [self.locationManager requestLocation];
    }
  });
}

- (void)locationManagerDidChangeAuthorization:(CLLocationManager *)manager
{
  if (self.pendingResolve == nil) {
    return;
  }
  CLAuthorizationStatus status;
  if (@available(iOS 14.0, *)) {
    status = manager.authorizationStatus;
  } else {
    status = [CLLocationManager authorizationStatus];
  }

  if (status == kCLAuthorizationStatusAuthorizedWhenInUse ||
      status == kCLAuthorizationStatusAuthorizedAlways) {
    [manager requestLocation];
  } else if (status == kCLAuthorizationStatusDenied ||
             status == kCLAuthorizationStatusRestricted) {
    [self rejectWithCode:@"PERMISSION_DENIED" message:@"Location permission is denied"];
  }
}

- (void)locationManager:(CLLocationManager *)manager
     didUpdateLocations:(NSArray<CLLocation *> *)locations
{
  CLLocation *latest = locations.lastObject;
  if (latest != nil && latest.horizontalAccuracy >= 0) {
    [self resolveWithLocation:latest];
  }
}

- (void)locationManager:(CLLocationManager *)manager didFailWithError:(NSError *)error
{
  [self rejectWithCode:@"LOCATION_ERROR" message:error.localizedDescription ?: @"Failed to get location"];
}

- (void)invalidate
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self cleanupPending];
  });
}

@end
