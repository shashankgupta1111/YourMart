#import <AudioToolbox/AudioToolbox.h>
#import <Foundation/Foundation.h>
#import <React/RCTBridgeModule.h>

@interface OrderRingtoneModule : NSObject <RCTBridgeModule>
@property (nonatomic, strong, nullable) NSTimer *ringTimer;
- (void)playAlertPulse;
- (void)stopRingingInternal;
@end

@implementation OrderRingtoneModule

RCT_EXPORT_MODULE(OrderRingtone);

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (void)playAlertPulse
{
  // System alert chime + vibrate pulse on iOS
  AudioServicesPlayAlertSound(1005);
}

RCT_EXPORT_METHOD(startRinging)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self stopRingingInternal];
    [self playAlertPulse];
    self.ringTimer = [NSTimer scheduledTimerWithTimeInterval:1.8
                                                      target:self
                                                    selector:@selector(playAlertPulse)
                                                    userInfo:nil
                                                     repeats:YES];
  });
}

RCT_EXPORT_METHOD(stopRinging)
{
  dispatch_async(dispatch_get_main_queue(), ^{
    [self stopRingingInternal];
  });
}

- (void)stopRingingInternal
{
  if (self.ringTimer != nil) {
    [self.ringTimer invalidate];
    self.ringTimer = nil;
  }
}

- (void)invalidate
{
  [self stopRingingInternal];
}

@end
