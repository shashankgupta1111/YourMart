import { CustomerStackParamList, CustomerTabParamList } from '../../navigation/types';

export type CustomerFeatureStackParamList = CustomerStackParamList & {
  ProductDetail: {
    productId: string;
    shopId?: string;
  };
};

export type CustomerFeatureTabParamList = CustomerTabParamList;
