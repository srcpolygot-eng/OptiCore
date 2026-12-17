package com.opticore.modules

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * Registers all OptiCore native modules with the React Native bridge.
 */
class OptiCorePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
      listOf(
          DeviceHealthModule(reactContext),
          StorageModule(reactContext),
          DuplicateModule(reactContext),
          JunkModule(reactContext),
          AppManagerModule(reactContext),
          DatabaseModule(reactContext),
      )

  override fun createViewManagers(
      reactContext: ReactApplicationContext
  ): List<ViewManager<*, *>> = emptyList()
}
